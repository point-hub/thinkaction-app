import type { IThumbnailSource } from '~/composables/api/goals';
import type { IUnsplashPhoto } from '~/composables/api/unsplash';

export interface IForm {
  specific: string
  measurable: string
  relevant: string
  achievable: string
  time: Date
  visibility: 'public' | 'private' | 'supporters'
  thumbnail_url: string
  thumbnail_blob: Blob | null | undefined
  thumbnail_source: IThumbnailSource | null
  unsplash_download_location: string | null
}

export interface IFormErrors {
  specific: string[]
  measurable: string[]
  relevant: string[]
  achievable: string[]
  time: string[]
  visibility: string[]
  thumbnail_url: string[]
  thumbnail_blob: string[]
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const createDefaultForm = (): IForm => ({
  specific: '',
  measurable: '',
  relevant: '',
  achievable: '',
  time: new Date(Date.now() + SEVEN_DAYS_MS),
  visibility: 'public',
  thumbnail_url: '',
  thumbnail_blob: null,
  thumbnail_source: null,
  unsplash_download_location: null,
});

const createDefaultFormErrors = (): IFormErrors => ({
  specific: [],
  measurable: [],
  relevant: [],
  achievable: [],
  time: [],
  visibility: [],
  thumbnail_url: [],
  thumbnail_blob: [],
});

export const useForm = () => useState<IForm>('goal-create-form', createDefaultForm);

export const useFormErrors = () => useState<IFormErrors>('goal-create-form-errors', createDefaultFormErrors);

export const useFormGoalCreate = () => {
  const form = useForm();
  const formErrors = useFormErrors();

  const addSmartGoal = (data: IForm) => {
    form.value.specific = data.specific;
    form.value.measurable = data.measurable;
    form.value.achievable = data.achievable;
    form.value.relevant = data.relevant;
    form.value.time = new Date(Date.now() + SEVEN_DAYS_MS);
  };

  const addThumbnail = (thumbnail_blob: Blob) => {
    form.value.thumbnail_blob = thumbnail_blob;
  };

  const setUnsplashThumbnail = (photo: IUnsplashPhoto) => {
    form.value.thumbnail_source = {
      source: 'unsplash',
      unsplash_photo_id: photo.id,
      photographer_name: photo.photographer.name,
      photographer_url: photo.photographer.url,
    };
    form.value.unsplash_download_location = photo.download_location;
  };

  const clearThumbnailSource = () => {
    form.value.thumbnail_source = null;
    form.value.unsplash_download_location = null;
  };

  const addVisibility = (visibility: 'public' | 'private' | 'supporters') => {
    form.value.visibility = visibility;
  };

  const resetForm = () => {
    form.value = createDefaultForm();
  };

  const resetFormErrors = () => {
    formErrors.value = createDefaultFormErrors();
  };

  return {
    form,
    formErrors,
    addSmartGoal,
    addThumbnail,
    setUnsplashThumbnail,
    clearThumbnailSource,
    addVisibility,
    resetForm,
    resetFormErrors,
  };
};
