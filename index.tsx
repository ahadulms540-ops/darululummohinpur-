/* tslint:disable */
/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */
import { GenerateVideosParameters, GoogleGenAI } from '@google/genai';

// --- DOM Element References ---
const promptEl = document.querySelector('#prompt-input') as HTMLTextAreaElement;
const fileInput = document.querySelector('#file-input') as HTMLInputElement;
const imageUploadArea = document.querySelector('#image-upload-area') as HTMLDivElement;
const imagePreviewContainer = document.querySelector('#image-preview-container') as HTMLDivElement;
const imgPreview = document.querySelector('#img-preview') as HTMLImageElement;
const removeImageButton = document.querySelector('#remove-image-button') as HTMLButtonElement;
const generateButton = document.querySelector('#generate-button') as HTMLButtonElement;
const statusEl = document.querySelector('#status') as HTMLParagraphElement;
const loader = document.querySelector('#loader') as HTMLDivElement;
const loadingStatus = document.querySelector('#loading-status') as HTMLParagraphElement;
const outputPlaceholder = document.querySelector('#output-placeholder') as HTMLDivElement;
const videoContainer = document.querySelector('#video-container') as HTMLDivElement;
const videoEl = document.querySelector('#video') as HTMLVideoElement;
const downloadButton = document.querySelector('#download-button') as HTMLButtonElement;
const quotaErrorEl = document.querySelector('#quota-error') as HTMLDivElement;
const openKeyEl = document.querySelector('#open-key') as HTMLButtonElement;

// --- App State ---
let base64data = '';
let videoObjectUrl: string | null = null;
let loadingInterval: number;

const LOADING_MESSAGES = [
  'Warming up the AI engines...',
  'Composing the digital masterpiece...',
  'Painting with pixels...',
  'Gathering stardust for your video...',
  'Rendering the final frames...',
  'Almost there, polishing the details...',
];

// --- Helper Functions ---
function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result as string;
      resolve(url.split(',')[1]);
    };
    reader.readAsDataURL(blob);
  });
}

function downloadFile(url: string, filename: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

async function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// --- UI Management ---
function setUIState(state: 'idle' | 'loading' | 'error' | 'success') {
  generateButton.disabled = state === 'loading';
  promptEl.disabled = state === 'loading';
  fileInput.disabled = state === 'loading';

  loader.style.display = state === 'loading' ? 'block' : 'none';
  outputPlaceholder.style.display = state === 'idle' ? 'block' : 'none';
  videoContainer.style.display = state === 'success' ? 'block' : 'none';
  quotaErrorEl.style.display = 'none';

  if (state === 'loading') {
    let messageIndex = 0;
    loadingStatus.textContent = LOADING_MESSAGES[messageIndex];
    loadingInterval = window.setInterval(() => {
      messageIndex = (messageIndex + 1) % LOADING_MESSAGES.length;
      loadingStatus.textContent = LOADING_MESSAGES[messageIndex];
    }, 3000);
  } else {
    clearInterval(loadingInterval);
  }

  if (state !== 'error') {
    statusEl.textContent = '';
    statusEl.classList.remove('error');
  }
}

// --- Core Logic ---
async function generateContent(prompt: string, imageBytes: string) {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  const config: GenerateVideosParameters = {
    model: 'veo-2.0-generate-001',
    prompt,
    config: {
      numberOfVideos: 1,
    },
  };

  if (imageBytes) {
    config.image = {
      imageBytes,
      mimeType: 'image/png', // Assuming PNG, adjust if other types are allowed
    };
  }

  let operation = await ai.models.generateVideos(config);

  while (!operation.done) {
    console.log('Waiting for completion...');
    await delay(10000); // Increased delay as per best practices
    operation = await ai.operations.getVideosOperation({ operation });
  }

  const videos = operation.response?.generatedVideos;
  if (!videos || videos.length === 0) {
    throw new Error('No videos were generated.');
  }

  const video = videos[0];
  const url = decodeURIComponent(video.video.uri);
  const res = await fetch(`${url}&key=${process.env.API_KEY}`);
  const blob = await res.blob();
  
  if (videoObjectUrl) {
    URL.revokeObjectURL(videoObjectUrl);
  }
  videoObjectUrl = URL.createObjectURL(blob);
  videoEl.src = videoObjectUrl;
}

async function handleGenerateClick() {
  const userPrompt = promptEl.value.trim();
  if (!userPrompt) {
    statusEl.textContent = 'Please enter a prompt.';
    statusEl.classList.add('error');
    return;
  }

  setUIState('loading');

  // Append instructions for the model to generate a short, vertical video
  const finalPrompt = `${userPrompt}, short video, 9:16 aspect ratio`;

  try {
    await generateContent(finalPrompt, base64data);
    setUIState('success');
  } catch (e) {
    console.error(e);
    setUIState('error');
    try {
      // Attempt to parse structured API errors
      const err = JSON.parse(e.message);
      if (err.error.code === 429) {
        quotaErrorEl.style.display = 'block';
      } else {
        statusEl.textContent = `Error: ${err.error.message}`;
      }
    } catch (parseError) {
      statusEl.textContent = `An unexpected error occurred: ${e.message}`;
    }
    statusEl.classList.add('error');
  }
}

// --- Event Listeners ---
fileInput.addEventListener('change', async (e) => {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (file) {
    base64data = await blobToBase64(file);
    imgPreview.src = URL.createObjectURL(file);
    imagePreviewContainer.style.display = 'block';
    imageUploadArea.style.display = 'none';
  }
});

removeImageButton.addEventListener('click', () => {
  base64data = '';
  imgPreview.src = '';
  fileInput.value = ''; // Reset file input
  imagePreviewContainer.style.display = 'none';
  imageUploadArea.style.display = 'block';
});

generateButton.addEventListener('click', handleGenerateClick);

downloadButton.addEventListener('click', () => {
  if (videoObjectUrl) {
    downloadFile(videoObjectUrl, 'generated-video.mp4');
  }
});

openKeyEl.addEventListener('click', async () => {
  await window.aistudio?.openSelectKey();
});

// --- Initial Setup ---
setUIState('idle');