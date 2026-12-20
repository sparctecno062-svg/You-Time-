import { GoogleGenAI } from '@google/genai';

const apiKey = process.env['GEMINI_API_KEY'];

export const isGeminiConfigured = (): boolean => {
  return Boolean(apiKey && apiKey.trim().length > 0 && apiKey !== 'MY_GEMINI_API_KEY');
};

let client: GoogleGenAI | null = null;

export const getGeminiClient = (): GoogleGenAI => {
  if (!isGeminiConfigured()) {
    throw new Error('Модели AI пайваст нест');
  }
  if (!client) {
    client = new GoogleGenAI({
      apiKey: process.env['GEMINI_API_KEY'],
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return client;
};

export const AVAILABLE_AI_MODELS = [
  {
    id: 'gemini-helium',
    name: 'Gemini Helium',
    description: 'Тез ва дақиқ барои саволҳо, навиштани сенария ва сӯҳбати ҳаррӯза',
    supportsThinking: true,
  },
  {
    id: 'gemini-3.5-flash-lite',
    name: 'Gemini 3.5 Flash Lite',
    description: 'Ҷавобҳои фаврӣ бо суръати баландтарин',
    supportsThinking: true,
  },
] as const;

export type AllowedAiModel = (typeof AVAILABLE_AI_MODELS)[number]['id'];

export const normalizeAiModel = (model?: string): AllowedAiModel => {
  if (model === 'gemini-3.5-flash-lite') return 'gemini-3.5-flash-lite';
  return 'gemini-helium';
};
