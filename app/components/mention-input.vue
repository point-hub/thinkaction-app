<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { normalizeMentionLabel, sanitizeMentionsForPayload, type IMention } from '~/composables/mention-tokens';

export interface MentionOption extends IMention {
  avatar_url?: string
}

const props = withDefaults(defineProps<{
  modelValue: string
  placeholder?: string
  options: Record<string, MentionOption[]>
  triggers?: string[]
  loading?: boolean
  autofocus?: boolean
  debounceTimer?: number
  disabled?: boolean
  maxlength?: number
}>(), {
  placeholder: '',
  triggers: () => ['@'],
  loading: false,
  autofocus: false,
  debounceTimer: 150,
  disabled: false,
});

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'update:mentions': [mentions: MentionOption[]]
  'search': [payload: { trigger: '@' | '#'; query: string }]
  'show-suggestions': [value: boolean]
  'keydown': [event: KeyboardEvent]
}>();

const textareaRef = ref<HTMLTextAreaElement | null>(null);
const isOpen = ref(false);
const activeIndex = ref(0);
const activeTrigger = ref<'@' | '#' | null>(null);
const triggerStart = ref(-1);
const query = ref('');

// Persistent cache across searches so replacing options on a new @search
// never drops previously selected mentions.
const pickedMentions = ref<MentionOption[]>([]);
let searchTimer: ReturnType<typeof setTimeout> | null = null;

const triggerRegex = computed(() => {
  const escaped = props.triggers.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('');
  return new RegExp(`(?:^|[\\s(])([${escaped}])([a-zA-Z0-9._-]*)$`);
});

const filteredOptions = computed(() => {
  if (!activeTrigger.value) return [];
  const list = props.options[activeTrigger.value] ?? [];
  const needle = query.value.toLowerCase();
  if (!needle) return list;
  return list.filter(opt => normalizeMentionLabel(opt.label).toLowerCase().includes(needle));
});

const resizeTextarea = () => {
  const el = textareaRef.value;
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
};

const emitActiveMentions = (text: string) => {
  const active = sanitizeMentionsForPayload(text, pickedMentions.value);
  const byId = new Map(pickedMentions.value.map(m => [m._id, m]));
  emit(
    'update:mentions',
    active.map(m => ({
      ...m,
      avatar_url: byId.get(m._id)?.avatar_url,
    })),
  );
};

const closeSuggestions = () => {
  if (searchTimer) {
    clearTimeout(searchTimer);
    searchTimer = null;
  }
  isOpen.value = false;
  activeTrigger.value = null;
  triggerStart.value = -1;
  query.value = '';
  activeIndex.value = 0;
};

const scheduleSearch = (trigger: '@' | '#', q: string) => {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    emit('search', { trigger, query: q });
  }, props.debounceTimer);
};

const updateTriggerFromCaret = () => {
  const el = textareaRef.value;
  if (!el) return;

  const caret = el.selectionStart ?? props.modelValue.length;
  const beforeCaret = props.modelValue.slice(0, caret);
  const match = beforeCaret.match(triggerRegex.value);

  if (match && match[1]) {
    const matchedTrigger = match[1] as '@' | '#';
    const matchedQuery = match[2] ?? '';
    activeTrigger.value = matchedTrigger;
    query.value = matchedQuery;
    triggerStart.value = caret - matchedQuery.length - 1;
    isOpen.value = true;
    activeIndex.value = 0;
    scheduleSearch(matchedTrigger, matchedQuery);
  } else {
    closeSuggestions();
  }
};

const onInput = (event: Event) => {
  const value = (event.target as HTMLTextAreaElement).value;
  emit('update:modelValue', value);
  nextTick(() => {
    resizeTextarea();
    updateTriggerFromCaret();
    emitActiveMentions(value);
  });
};

const selectOption = (option: MentionOption) => {
  if (!activeTrigger.value || triggerStart.value < 0) return;

  const trigger = activeTrigger.value;
  const start = triggerStart.value;
  const end = start + query.value.length + 1;
  const cleanLabel = normalizeMentionLabel(option.label);

  const before = props.modelValue.slice(0, start);
  const after = props.modelValue.slice(end);
  const inserted = `${trigger}${cleanLabel} `;
  const nextValue = `${before}${inserted}${after}`;

  const existingIdx = pickedMentions.value.findIndex(m => m._id === option._id);
  const normalized: MentionOption = {
    _id: option._id,
    label: cleanLabel,
    link: option.link || `/@${cleanLabel}`,
    avatar_url: option.avatar_url,
  };
  if (existingIdx >= 0) {
    pickedMentions.value[existingIdx] = normalized;
  } else {
    pickedMentions.value.push(normalized);
  }

  emit('update:modelValue', nextValue);
  emitActiveMentions(nextValue);
  closeSuggestions();

  nextTick(() => {
    resizeTextarea();
    const el = textareaRef.value;
    if (el) {
      el.focus();
      const cursorPos = before.length + inserted.length;
      el.setSelectionRange(cursorPos, cursorPos);
    }
  });
};

const onKeydown = (event: KeyboardEvent) => {
  if (isOpen.value && filteredOptions.value.length) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      activeIndex.value = (activeIndex.value + 1) % filteredOptions.value.length;
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      activeIndex.value = (activeIndex.value - 1 + filteredOptions.value.length) % filteredOptions.value.length;
      return;
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      event.stopPropagation();
      const chosen = filteredOptions.value[activeIndex.value];
      if (chosen) selectOption(chosen);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      closeSuggestions();
      return;
    }
  } else if (isOpen.value && event.key === 'Escape') {
    event.preventDefault();
    closeSuggestions();
    return;
  }

  emit('keydown', event);
};

watch(isOpen, (val) => {
  emit('show-suggestions', val);
});

watch(() => props.modelValue, (val) => {
  if (!val) {
    pickedMentions.value = [];
    closeSuggestions();
  }
  nextTick(resizeTextarea);
});

watch(filteredOptions, (list) => {
  if (activeIndex.value >= list.length) {
    activeIndex.value = 0;
  }
});

onMounted(() => {
  resizeTextarea();
  if (props.autofocus) {
    nextTick(() => textareaRef.value?.focus());
  }
});

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer);
});

defineExpose({ textareaRef });
</script>

<template>
  <div class="relative w-full">
    <textarea
      ref="textareaRef"
      rows="1"
      :value="modelValue"
      :placeholder="placeholder"
      :disabled="disabled"
      :maxlength="maxlength"
      data-cy="comment-input"
      class="w-full resize-none px-2 py-2 text-sm border-b border-gray-300 focus:border-blue-500 focus:outline-none bg-transparent leading-snug"
      @input="onInput"
      @keydown="onKeydown"
      @click="updateTriggerFromCaret"
      @blur="closeSuggestions"
    />

    <div
      v-if="isOpen"
      data-cy="mention-suggestions"
      class="absolute bottom-full left-0 mb-1 w-full max-w-xs max-h-52 overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-lg z-50"
    >
      <div v-if="loading && !filteredOptions.length" class="px-3 py-2 text-xs text-slate-400 italic">
        Searching users...
      </div>
      <div v-else-if="!filteredOptions.length" class="px-3 py-2 text-xs text-slate-400 italic">
        No users found
      </div>
      <button
        v-for="(option, idx) in filteredOptions"
        :key="option._id"
        type="button"
        data-cy="mention-suggestion-item"
        class="w-full flex items-center gap-2 px-3 py-2 text-left text-sm transition-colors"
        :class="idx === activeIndex ? 'bg-blue-50 text-blue-700' : 'hover:bg-slate-50 text-slate-800'"
        @mousedown.prevent="selectOption(option)"
      >
        <img
          v-if="option.avatar_url"
          :src="option.avatar_url"
          :alt="option.label"
          class="w-6 h-6 rounded-full object-cover shrink-0"
        >
        <span
          v-else
          class="w-6 h-6 rounded-full bg-slate-200 text-slate-600 text-xs font-semibold flex items-center justify-center shrink-0 uppercase"
        >
          {{ normalizeMentionLabel(option.label).slice(0, 1) }}
        </span>
        <span class="truncate font-medium">@{{ normalizeMentionLabel(option.label) }}</span>
      </button>
    </div>
  </div>
</template>
