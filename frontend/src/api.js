import { mockResponse, mockUncertainResponse } from './mockData.js';

const REQUEST_TIMEOUT_MS = 35_000; // Slightly above backend's 30s Gemini timeout
const DEFAULT_ERROR_MESSAGE = 'Something went wrong. Please try again.';
const SERVICE_UNAVAILABLE_MESSAGE =
  'Diagnosis service is unavailable. Please try again later.';
const TIMEOUT_ERROR_MESSAGE =
  'The request took too long and timed out. Please try again.';
const NETWORK_ERROR_MESSAGE =
  "Can't reach the server. Please check your connection and try again.";

/**
 * Predicts plant disease from an uploaded leaf image file.
 * Uses mock data when VITE_USE_MOCK is "true"; otherwise posts to the backend API.
 * @param {File} file
 * @param {string} [crop='Other/not sure']
 * @returns {Promise<object>}
 */
export async function predictDisease(file, crop = 'Other/not sure') {
  if (import.meta.env.VITE_USE_MOCK === 'true') {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return import.meta.env.VITE_MOCK_STATUS === 'uncertain'
      ? mockUncertainResponse
      : mockResponse;
  }

  const formData = new FormData();
  formData.append('image', file);
  formData.append('crop', crop);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response;
  try {
    response = await fetch(`${import.meta.env.VITE_API_URL}/predict`, {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new Error(TIMEOUT_ERROR_MESSAGE);
    }
    throw new Error(NETWORK_ERROR_MESSAGE);
  } finally {
    clearTimeout(timeoutId);
  }

  if (!response.ok) {
    let errorMessage = DEFAULT_ERROR_MESSAGE;
    if (response.status === 503) {
      errorMessage = SERVICE_UNAVAILABLE_MESSAGE;
    } else if (response.status === 504) {
      errorMessage = TIMEOUT_ERROR_MESSAGE;
    }
    try {
      const data = await response.json();
      if (data?.error) {
        errorMessage = data.error;
      }
    } catch {
      // Fall back to status-appropriate message when response body is not valid JSON
    }
    throw new Error(errorMessage);
  }

  return response.json();
}
