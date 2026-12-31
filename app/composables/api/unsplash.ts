import type { IPagination } from '~/types/global';

export interface IUnsplashPhoto {
  id: string
  alt_description?: string | null
  width?: number
  height?: number
  urls: {
    thumb: string
    small: string
    regular: string
  }
  download_location: string
  photographer: {
    name: string
    username: string
    url: string
  }
}

export interface IUnsplashSearchResponse {
  data: IUnsplashPhoto[]
  pagination: IPagination
}

export const useApiUnsplash = () => {
  const config = useRuntimeConfig();
  const baseURL = config.public.apiBase;

  const search = async (query: string, page = 1, perPage = 12) => {
    return await useApiClientFetch<IUnsplashSearchResponse>('/images/unsplash/search', {
      baseURL,
      method: 'GET',
      query: {
        query,
        page,
        per_page: perPage,
      },
      credentials: 'include',
    });
  };

  const trackDownload = async (photoId: string, downloadLocation: string) => {
    try {
      await useApiClientFetch<{ success?: boolean }>('/images/unsplash/download', {
        baseURL,
        method: 'POST',
        body: {
          photo_id: photoId,
          download_location: downloadLocation,
        },
        credentials: 'include',
      });
    } catch {
      // Non-blocking per Unsplash integration contract
    }
  };

  return {
    search,
    trackDownload,
  };
};
