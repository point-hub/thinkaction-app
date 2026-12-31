<script setup lang="ts">
import { useApiGoals, type IGoal, type IGoalProgress } from '~/composables/api/goals';
import { ref, computed, onMounted } from 'vue';
import { useApiCheers } from '~/composables/api/cheers';
import { useApiComments } from '~/composables/api/comments';
import { useApiUsers } from '~/composables/api/users';
import { sanitizeMentionsForPayload, useMentionTokens } from '~/composables/mention-tokens';

const config = useRuntimeConfig();
const appBaseURL = config.public.appBase;

const props = defineProps<{
  initialCommentsOpen?: boolean
  initialProgressId?: string
}>();

const goal = defineModel<IGoal>('goal');

const { user: myUser } = useAuth();

/* Card Goal Action Menu Section */
const isMenuOpen = ref(false);
function toggleMenu() {
  isMenuOpen.value = !isMenuOpen.value;
}

/* Cheers Section */
const isProcessingCheer = ref(false);
const onCheer = async () => {
  if (isProcessingCheer.value) return;
  isProcessingCheer.value = true;

  if (goal.value == null) {
    isProcessingCheer.value = false;
    return;
  }

  // If already cheered, remove cheer
  if (goal.value.my_cheered_id) {
    await useApiCheers().remove(goal.value.my_cheered_id);
    goal.value = {
      ...goal.value,
      my_cheered_id: '',
      total_cheers: goal.value.total_cheers - 1,
    };
    isProcessingCheer.value = false;
    return;
  }

  const response = await useApiCheers().create({ goal_id: goal.value._id });
  goal.value = {
    ...goal.value,
    my_cheered_id: response.inserted_id,
    total_cheers: goal.value.total_cheers + 1,
  };
  isProcessingCheer.value = false;
};

/* Edit Goal Section */
function editGoal() {
  isMenuOpen.value = false;
}

/* Complete Goal Section */
const completeGoal = async () => {
  navigateTo('/complete/create-thumbnail?goal_id=' + goal.value?._id);
};

/* Delete Goal Section */
const isDeleted = ref(false);
const deleteGoal = async () => {
  const confirmed = window.confirm('Are you sure you want to delete this goal? This action cannot be undone.');
  if (!confirmed) return;

  await useApiGoals().remove(goal.value?._id as string);
  isMenuOpen.value = false;

  isDeleted.value = true;
};

/**
 * Comments Section
 */
const isCommentsModalOpen = ref(false);
const selectedProgressId = ref<string | null>(props.initialProgressId ?? null);
const inputComment = ref('');
const isCommenting = ref(false);

const resolveProgress = (progressId?: string, fallback?: IGoalProgress | null) => {
  if (fallback) return fallback;
  if (!progressId) return undefined;
  return goal.value?.progress?.find(p => p._id === progressId);
};

onMounted(() => {
  if (props.initialCommentsOpen) {
    isCommentsModalOpen.value = true;
  }
});

type Trigger = '@' | '#'

interface MentionOption {
  _id: string
  label: string
  avatar_url?: string
  link?: string
}

const userOptions = ref<MentionOption[]>([]);

const tokenizedComments = computed(() =>
  goal.value?.comments.map((_, index) =>
    useMentionTokens(goal.value?.comments[index]?.comment ?? '', goal.value?.comments[index]?.mentions),
  ),
);

const isMentionLoading = ref(false);
const mentions = ref<MentionOption[]>([]);
const onSearchMention = async (payload: { trigger: Trigger; query: string }) => {
  isMentionLoading.value = true;

  const response = await useApiUsers().retrieveAll({ username: payload.query });
  userOptions.value = response.data.map((u: IUser) => {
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

const openCommentsModal = () => {
  isCommentsModalOpen.value = true;
};

const onComment = async () => {
  if (isCommenting.value) return;
  const trimmed = inputComment.value.trim();
  if (!trimmed || !goal.value) return;

  isCommenting.value = true;
  const cleanMentions = sanitizeMentionsForPayload(trimmed, mentions.value);

  try {
    const res = await useApiComments().create({
      goal_id: goal.value?._id,
      created_by_id: myUser.value?._id,
      comment: trimmed,
      mentions: cleanMentions,
    });

    const createdId = res?._id ?? res?.inserted_id;
    if (goal.value.comments.length >= 2) {
      goal.value.comments.pop();
    }
    goal.value.comments.unshift({
      _id: createdId,
      goal_id: goal.value._id,
      comment: trimmed,
      mentions: cleanMentions,
      created_by_id: myUser.value?._id,
      created_by: myUser.value ?? undefined,
      created_at: new Date(),
    });

    goal.value.total_comments++;
    inputComment.value = '';
    mentions.value = [];
  } catch (error) {
    handleError(error);
  } finally {
    isCommenting.value = false;
  }
};

const deletingCommentId = ref<string | null>(null);

const canDeleteComment = (comment?: { _id?: string; created_by_id?: string; created_by?: IUser }) => {
  if (!myUser.value?._id || !comment?._id) return false;
  const authorId = comment.created_by?._id ?? comment.created_by_id;
  return Boolean(authorId && myUser.value._id === authorId);
};

const onDeleteComment = async (comment: { _id?: string; created_by_id?: string; created_by?: IUser }) => {
  if (!comment._id || !canDeleteComment(comment) || deletingCommentId.value) return;
  deletingCommentId.value = comment._id;

  try {
    await useApiComments().remove(comment._id);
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

const isShowSuggestions = ref(false);
const showSuggestions = (val: boolean) => {
  isShowSuggestions.value = val;
};

const onEnterComment = (e: KeyboardEvent) => {
  if (e.key !== 'Enter') return;
  if (e.shiftKey || isShowSuggestions.value) return;
  e.preventDefault();
  onComment();
};

/**
 * Share Section
 */
const isSharePopupOpen = ref(false); // State for the share popup

const openSharePopup = () => {
  isSharePopupOpen.value = true;
};

const closeSharePopup = () => {
  isSharePopupOpen.value = false;
};

const goalShareLink = computed(() => {
  if (!goal.value?._id) return '';
  return `${appBaseURL}/goals/${goal.value._id}`;
});

const isWithin7Days = (createdAt: string | Date) => {
  const created = new Date(createdAt);
  const now = new Date();

  const diffInDays = (now.getTime() - created.getTime()) / (1000 * 60 * 60 * 24);

  return diffInDays <= 7;
};
</script>

<template>
  <div v-if="!isDeleted" class="w-full">

    <div class="mb-2 lg:rounded-xl bg-white shadow-lg">
      <div class="p-4 flex items-center justify-between">
        <div class="flex items-center gap-3 cursor-pointer" @click="navigateTo(`/@${goal?.created_by?.username}`)">
          <avatar :user="goal?.created_by" />
          <div class="flex flex-col">
            <span class="font-semibold text-base">{{ goal?.created_by?.username }}</span>
            <span class="font-extralight text-xs">{{ goal?.created_by?.profile?.status }}</span>
          </div>
        </div>

        <div class="relative ml-auto">
          <!-- Dots button -->
          <div
            v-if="myUser?._id === goal?.created_by?._id"
            class="i-mdi-dots-vertical text-2xl cursor-pointer text-gray-500 hover:text-gray-900 transition-colors"
            @click="toggleMenu"
          />

          <!-- Dropdown menu -->
          <transition name="slide-down">
            <div
              v-if="isMenuOpen"
              class="absolute right-0 mt-2 w-48 rounded-md shadow-xl bg-white ring-1 ring-black ring-opacity-5 z-50"
              @click.stop
            >
              <div
                class="py-1"
                role="menu"
                aria-orientation="vertical"
                aria-labelledby="options-menu"
              >
                <button
                  v-if="isWithin7Days(goal?.created_at!) && myUser?._id === goal?.created_by?._id && goal?.status === 'in-progress'"
                  class="flex w-full items-center px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 hover:text-gray-900"
                  role="menuitem"
                  @click="completeGoal"
                >
                  <span class="i-lucide:square-check-big w-4 h-4 mr-2" />
                  Complete Goal
                </button>
                <button
                  v-if="myUser?._id === goal?.created_by?._id"
                  class="flex w-full items-center px-4 py-2 text-sm text-red-600 hover:bg-red-50 hover:text-red-700"
                  role="menuitem"
                  @click="deleteGoal"
                >
                  <span class="i-lucide:trash-2 w-4 h-4 mr-2" />
                  Delete Goal
                </button>
              </div>
            </div>
          </transition>
        </div>

        <!-- BACKDROP (for click-outside) -->
        <div
          v-if="isMenuOpen"
          class="fixed inset-0 z-40"
          @click="isMenuOpen = false"
        />

      </div>

      <!-- Story Progress -->
      <template v-if="goal?.progress?.length ?? 0 > 0">
        <card-goal-story v-model:goal="goal" />
      </template>

      <!-- Goal Thumbnail -->
      <div class="w-full bg-gray-200 object-cover">
        <img :src="goal?.thumbnail_url" alt="">
      </div>
      <p
        v-if="goal?.thumbnail_source?.source === 'unsplash' && goal?.thumbnail_source?.photographer_name"
        data-cy="unsplash-attribution"
        class="px-4 pt-1.5 text-[11px] text-slate-400"
      >
        Photo by
        <a
          :href="`${goal.thumbnail_source.photographer_url || 'https://unsplash.com'}${(goal.thumbnail_source.photographer_url || '').includes('?') ? '&' : '?'}utm_source=thinkaction&utm_medium=referral`"
          target="_blank"
          rel="noopener noreferrer"
          class="underline hover:text-slate-600"
        >
          {{ goal.thumbnail_source.photographer_name }}
        </a>
        on
        <a
          href="https://unsplash.com/?utm_source=thinkaction&utm_medium=referral"
          target="_blank"
          rel="noopener noreferrer"
          class="underline hover:text-slate-600"
        >
          Unsplash
        </a>
      </p>

      <div
        v-if="goal?.status === 'achieved'"
        class="bg-gradient-to-r from-[#FFC107] via-[#FFE000] to-[#FFC107] lg:-mx-2
         py-2 px-4 text-center text-[#996515] flex items-center justify-center gap-2
         shadow-lg duration-300"
      >
        <span class="i-lets-icons:check-fill" />
        <span class="i-fa7-solid:glass-cheers" />
        <span class="i-gridicons:trophy" />
        <span class="font-bold uppercase tracking-wide">
          Achieved
        </span>
        <span class="i-gridicons:trophy" />
        <span class="i-fa7-solid:glass-cheers" />
        <span class="i-lets-icons:check-fill" />
      </div>

      <div
        v-if="goal?.status === 'failed'"
        class="bg-gradient-to-r from-[#CA0B00] via-[#F32013] to-[#CA0B00] lg:-mx-2
         py-2 px-4 text-center text-red-100 flex items-center justify-center gap-2
         shadow-lg duration-300"
      >
        <span class="i-jam:triangle-danger-f" />
        <span class="i-streamline-ultimate:smiley-wrong-bold" />
        <span class="i-ic:round-cancel" />
        <span class="font-bold uppercase tracking-wide">
          Failed
        </span>
        <span class="i-ic:round-cancel" />
        <span class="i-streamline-ultimate:smiley-wrong-bold" />
        <span class="i-jam:triangle-danger-f" />
      </div>

      <div class="p-4">
        <div class="flex gap-3 justify-between">
          <div class="flex gap-3">
            <!-- Cheers -->
            <div class="flex items-center gap-1">
              <div v-if="goal?.my_cheered_id" class="text-green-900 cursor-pointer transition-colors" @click="onCheer">
                <img src="/icons/cheers-filled.svg" alt="">
              </div>
              <div v-else class="i-lucide:biceps-flexed text-3xl cursor-pointer transition-colors" @click="onCheer" />
              <p class="font-lg">{{ formatShortNumber(goal?.total_cheers ?? 0) }}</p>
            </div>
            <!-- Comment -->
            <div class="flex items-center gap-1" @click="openCommentsModal">
              <div class="i-lucide:message-circle text-3xl cursor-pointer" />
              <p class="font-lg">{{ formatShortNumber(goal?.total_comments ?? 0) }}</p>
            </div>
            <!-- Share -->
            <div class="flex items-center gap-1">
              <div class="i-fa7-regular:share-alt text-3xl cursor-pointer" @click="openSharePopup" />
            </div>
          </div>
          <div>
            <!-- Timeleft -->
            <client-only>
              <div v-if="goal?.status === 'in-progress' && goal.created_at && isWithin7Days(goal.created_at)" class="flex items-center gap-1">
                <div class="bg-green-300 py-1 px-4 rounded-full text-xs">
                  {{ dateLeft(goal?.time) }}
                </div>
              </div>
            </client-only>
          </div>
        </div>
        <div class="text-sm mt-4">
          <p class="flex flex-col mt-1">
            <span class="font-semibold text-xs text-gray-400">Next week, I want to</span>
            <span class="whitespace-pre-wrap">{{ goal?.specific }}</span>
          </p>
          <p class="flex flex-col mt-1">
            <span class="font-semibold text-xs text-gray-400">I'll know it's done if</span>
            <span class="whitespace-pre-wrap">{{ goal?.measurable }}</span>
          </p>
          <p class="flex flex-col mt-1">
            <span class="font-semibold text-xs text-gray-400">This matters to me because</span>
            <span class="whitespace-pre-wrap">{{ goal?.relevant }}</span>
          </p>
          <p class="flex flex-col mt-1">
            <span class="font-semibold text-xs text-gray-400">Things I need to do to achieve this:</span>
            <span class="whitespace-pre-wrap">{{ goal?.achievable }}</span>
          </p>
        </div>
        <div class="text-sm border-t border-gray-200 mt-2 flex flex-col gap-2">
          <p v-if="goal?.comments?.length || myUser" class="mt-2 text-slate-900 font-bold">Comments</p>

          <div
            v-for="(comment, index) in tokenizedComments"
            :key="goal?.comments[index]?._id ?? index"
            data-cy="comment-item"
            class="flex items-start gap-2"
          >
            <avatar :size="24" :user="goal?.comments[index]?.created_by" />
            <div class="flex flex-col flex-1 min-w-0">
              <p class="space-x-1">
                <span class="font-semibold">{{ goal?.comments[index]?.created_by?.username }}</span>
                <span class="text-slate-700 whitespace-pre-wrap">
                  <template v-for="(t, i) in comment" :key="i">
                    <router-link
                      v-if="t.type === 'mention' && t.link"
                      :to="t.link"
                      data-cy="mention-link"
                      class="text-blue-600 hover:underline"
                    >
                      {{ t.text }}
                    </router-link>
                    <span v-else>
                      {{ t.text }}
                    </span>
                  </template>
                </span>
              </p>

              <span class="text-xs text-slate-400">
                <client-only>{{ timeAgo(goal?.comments[index]?.created_at) }}</client-only>
              </span>

              <div
                v-if="resolveProgress(goal?.comments[index]?.progress_id, goal?.comments[index]?.progress)"
                data-cy="comment-progress-embed"
                class="mt-1.5 p-2 rounded-lg bg-slate-50 border border-slate-200 flex items-center gap-2 max-w-full"
              >
                <img
                  v-if="resolveProgress(goal?.comments[index]?.progress_id, goal?.comments[index]?.progress)?.thumbnail_url || resolveProgress(goal?.comments[index]?.progress_id, goal?.comments[index]?.progress)?.media_url"
                  :src="resolveProgress(goal?.comments[index]?.progress_id, goal?.comments[index]?.progress)?.thumbnail_url || resolveProgress(goal?.comments[index]?.progress_id, goal?.comments[index]?.progress)?.media_url"
                  alt="Progress thumbnail"
                  class="w-10 h-10 rounded object-cover shrink-0"
                >
                <div class="min-w-0 flex-1">
                  <p class="text-xs text-slate-700 line-clamp-2">
                    {{ resolveProgress(goal?.comments[index]?.progress_id, goal?.comments[index]?.progress)?.caption }}
                  </p>
                  <p class="text-[11px] text-slate-400">
                    {{ dateProgress(resolveProgress(goal?.comments[index]?.progress_id, goal?.comments[index]?.progress)?.created_at) }}
                  </p>
                </div>
              </div>
            </div>
            <button
              v-if="canDeleteComment(goal?.comments[index])"
              type="button"
              aria-label="Delete comment"
              data-cy="delete-comment-btn"
              :disabled="deletingCommentId === goal?.comments[index]?._id"
              class="ml-auto shrink-0 p-1 text-slate-400 hover:text-red-600 transition-colors disabled:opacity-50"
              @click="onDeleteComment(goal?.comments[index]!)"
            >
              <span class="i-lucide:trash-2 text-base" />
            </button>
          </div>
          <p
            v-if="goal && goal.total_comments > 1"
            class="text-xs text-gray-500 mt-2 cursor-pointer"
            @click="openCommentsModal"
          >
            View all {{ goal.total_comments }} comments
          </p>
        </div>
        <form v-if="myUser" class="flex justify-between gap-2" @submit.prevent="onComment">
          <mention-input
            v-model="inputComment"
            class="flex-1"
            placeholder="Add a comment..."
            :options="{ '@': userOptions }"
            :loading="isMentionLoading"
            @show-suggestions="showSuggestions"
            @update:mentions="mentions = $event"
            @search="onSearchMention"
            @keydown="onEnterComment"
          />
          <div class="self-end">
            <base-button type="submit" variant="text" color="primary" data-cy="post-comment-btn">
              <span class="text-xs">POST</span>
            </base-button>
          </div>
        </form>
      </div>
    </div>

    <goal-comments
      v-model:goal="goal"
      v-model:is-open="isCommentsModalOpen"
      v-model:progress-id="selectedProgressId"
    />
    <goal-share :is-open="isSharePopupOpen" :goal-link="goalShareLink" @close="closeSharePopup" />
  </div>
</template>
