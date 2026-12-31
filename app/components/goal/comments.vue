<script setup lang="ts">
import type { IGoal } from '~/composables/api/goals';
import { ref, computed, watch } from 'vue';
import { useApiComments, type IComment } from '~/composables/api/comments';
import { useApiUsers } from '~/composables/api/users';
import { sanitizeMentionsForPayload, useMentionTokens } from '~/composables/mention-tokens';

/* =====================
 * Models & APIs
 * ===================== */
const goal = defineModel<IGoal>('goal');
const isOpen = defineModel<boolean>('isOpen', { default: false });

const apiComments = useApiComments();
const { user: myUser } = useAuth();

/* =====================
 * Comments state
 * ===================== */
const comments = ref<{
  data: IComment[]
  pagination?: {
    page?: number
    limit?: number
    total?: number
    has_next?: boolean
  }
}>({
  data: [],
});

/* =====================
 * Infinite scroll state
 * ===================== */
const page = ref(1);
const hasMore = ref(true);
const isLoadingMore = ref(false);
const scrollRef = ref<HTMLElement | null>(null);

/* =====================
 * Mentions
 * ===================== */
type Trigger = '@' | '#'

interface MentionOption {
  _id: string
  label: string
  avatar_url?: string
  link?: string
}

const userOptions = ref<MentionOption[]>([]);
const mentions = ref<MentionOption[]>([]);
const isMentionLoading = ref(false);
const isShowSuggestions = ref(false);

/* =====================
 * Tokenized comments
 * ===================== */
const tokenizedComments = computed(() =>
  comments.value.data.map((c) =>
    useMentionTokens(c.comment ?? '', c.mentions),
  ),
);

/* =====================
 * Fetch comments
 * ===================== */
const fetchComments = async (reset = false) => {
  if (!goal.value || isLoadingMore.value) return;
  if (!hasMore.value && !reset) return;

  isLoadingMore.value = true;

  if (reset) {
    page.value = 1;
    hasMore.value = true;
    comments.value.data = [];
  }

  const res = await apiComments.retrieveAll({
    filter: { goal_id: goal.value._id },
    sort: '-created_at',
    page: page.value,
    page_size: 50,
  });

  comments.value.data.push(...res.data);
  hasMore.value = res.pagination?.page < res.pagination?.page_count ? true : false;
  page.value++;

  isLoadingMore.value = false;
};

/* =====================
 * Scroll handler
 * ===================== */
const onScroll = async () => {
  if (!scrollRef.value || isLoadingMore.value || !hasMore.value) return;

  const el = scrollRef.value;
  const threshold = 80;

  if (el.scrollTop + el.clientHeight >= el.scrollHeight - threshold) {
    await fetchComments();
  }
};

/* =====================
 * Modal open
 * ===================== */
watch(isOpen, async (val) => {
  if (val) {
    await fetchComments(true);
  }
});

function closeModal() {
  isOpen.value = false;
}

/* =====================
 * Mention search
 * ===================== */
const onSearchMention = async (payload: { trigger: Trigger; query: string }) => {
  isMentionLoading.value = true;

  const res = await useApiUsers().retrieveAll({
    username: payload.query,
  });

  userOptions.value = res.data.map((u: IUser) => {
    const avatar = u.avatar?.public_path
      ? `${u.avatar?.public_domain}${u.avatar?.public_path}`
      : '';
    return {
      _id: u._id!,
      label: u.username!,
      avatar_url: avatar,
      link: `/@${u.username}`,
    };
  });

  isMentionLoading.value = false;
};

/* =====================
 * Comment submit
 * ===================== */
const inputComment = ref('');
const isCommenting = ref(false);

const onComment = async () => {
  if (isCommenting.value || !goal.value) return;
  const trimmed = inputComment.value.trim();
  if (!trimmed) return;

  isCommenting.value = true;
  const cleanMentions = sanitizeMentionsForPayload(trimmed, mentions.value);

  try {
    const res = await apiComments.create({
      goal_id: goal.value._id,
      created_by_id: myUser.value?._id,
      comment: trimmed,
      mentions: cleanMentions,
    });

    const createdId = res?._id ?? res?.inserted_id;
    const newComment: IComment = {
      _id: createdId,
      goal_id: goal.value._id,
      comment: trimmed,
      mentions: cleanMentions,
      created_by_id: myUser.value?._id,
      created_by: myUser.value as IUser,
      created_at: new Date(),
    };

    comments.value.data.unshift(newComment);
    goal.value.total_comments++;

    inputComment.value = '';
    mentions.value = [];
  } finally {
    isCommenting.value = false;
  }
};

/* =====================
 * Delete comment
 * ===================== */
const deletingCommentId = ref<string | null>(null);

const canDeleteComment = (comment?: IComment) => {
  if (!myUser.value?._id || !comment?._id) return false;
  const authorId = comment.created_by?._id ?? comment.created_by_id;
  return Boolean(authorId && myUser.value._id === authorId);
};

const onDeleteComment = async (comment: IComment) => {
  if (!comment._id || !canDeleteComment(comment) || deletingCommentId.value) return;
  deletingCommentId.value = comment._id;

  try {
    await apiComments.remove(comment._id);
    comments.value.data = comments.value.data.filter(c => c._id !== comment._id);
    if (goal.value) {
      goal.value.comments = goal.value.comments.filter(c => c._id !== comment._id);
      goal.value.total_comments = Math.max(0, (goal.value.total_comments ?? 1) - 1);
    }
    toast('Comment deleted.', { color: 'success' });
  } catch (error) {
    handleError(error);
    toast('Unable to delete comment.', { color: 'danger' });
  } finally {
    deletingCommentId.value = null;
  }
};

const onEnter = (e: KeyboardEvent) => {
  if (e.key !== 'Enter') return;
  if (e.shiftKey || isShowSuggestions.value) return;
  e.preventDefault();
  onComment();
};
</script>

<template>
  <transition name="fade">
    <div
      v-if="isOpen"
      class="fixed inset-0 bg-black/60 backdrop-blur-sm flex z-[999]
             items-end lg:items-center justify-center"
      @click.self="closeModal"
    >
      <div
        class="bg-white w-full max-w-lg rounded-t-2xl lg:rounded-2xl
               p-4 max-h-[80vh] flex flex-col"
      >
        <!-- Header -->
        <div class="flex justify-between items-center mb-3">
          <h2 class="font-semibold text-lg">Comments</h2>
          <button type="button" class="text-gray-500 hover:text-gray-800" aria-label="Close comments" @click="closeModal">
            <span class="i-lucide:x text-xl" />
          </button>
        </div>

        <!-- Comment List -->
        <div
          ref="scrollRef"
          class="flex flex-1 flex-col gap-3 py-4 overflow-y-auto"
          @scroll="onScroll"
        >
          <div
            v-for="(comment, index) in tokenizedComments"
            :key="comments.data[index]?._id ?? index"
            data-cy="comment-item"
            class="flex items-start gap-2"
          >
            <avatar :size="32" :user="comments.data[index]?.created_by" />

            <div class="flex flex-col flex-1 min-w-0">
              <span class="space-x-1 text-sm">
                <span class="font-semibold">
                  {{ comments.data[index]?.created_by?.username }}
                </span>

                <span class="whitespace-pre-wrap">
                  <template v-for="(t, i) in comment" :key="i">
                    <router-link
                      v-if="t.type === 'mention' && t.link"
                      :to="t.link"
                      data-cy="mention-link"
                      class="text-blue-600 hover:underline"
                      @click="closeModal"
                    >
                      {{ t.text }}
                    </router-link>
                    <span v-else>{{ t.text }}</span>
                  </template>
                </span>
              </span>

              <span class="text-xs text-slate-400">
                <client-only>
                  {{ timeAgo(comments.data[index]?.created_at) }}
                </client-only>
              </span>
            </div>

            <button
              v-if="canDeleteComment(comments.data[index])"
              type="button"
              aria-label="Delete comment"
              data-cy="delete-comment-btn"
              :disabled="deletingCommentId === comments.data[index]?._id"
              class="ml-auto shrink-0 p-1 text-slate-400 hover:text-red-600 transition-colors disabled:opacity-50"
              @click="onDeleteComment(comments.data[index]!)"
            >
              <span class="i-lucide:trash-2 text-base" />
            </button>
          </div>

          <div v-if="isLoadingMore" class="text-center text-xs text-gray-400 py-2">
            Loading more…
          </div>

          <div
            v-else-if="!hasMore && comments.data.length"
            class="text-center text-xs text-gray-400 py-2"
          >
            No more comments
          </div>
        </div>

        <!-- Input -->
        <form
          v-if="myUser"
          class="flex gap-2 mt-4"
          @submit.prevent="onComment"
        >
          <mention-input
            v-model="inputComment"
            class="flex-1"
            placeholder="Add a comment..."
            :options="{ '@': userOptions }"
            :loading="isMentionLoading"
            autofocus
            @show-suggestions="isShowSuggestions = $event"
            @update:mentions="mentions = $event"
            @search="onSearchMention"
            @keydown="onEnter"
          />

          <base-button type="submit" variant="text" color="primary" data-cy="post-comment-btn">
            <span class="text-xs">POST</span>
          </base-button>
        </form>
      </div>
    </div>
  </transition>
</template>
