import { GoogleGenAI, GenerateContentResponse, Modality } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY || "";

export const ai = new GoogleGenAI({ apiKey });

export type MessageRole = "user" | "model" | "system";

export interface ChatMessage {
  id: string;
  sessionId: string;
  role: MessageRole;
  content: string;
  timestamp: number;
  type?: "text" | "image" | "error";
  imageUrl?: string;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  lastUpdated: number;
}

export const MODELS = {
  CHAT: "gemini-3.1-pro-preview",
  IMAGE: "gemini-2.5-flash-image",
  FAST: "gemini-3-flash-preview",
};

export async function generateChatResponse(
  model: string,
  prompt: string,
  history: any[],
  image?: { data: string; mimeType: string },
  tools?: any[]
): Promise<GenerateContentResponse> {
  const parts: any[] = [{ text: prompt }];
  
  if (image) {
    parts.push({
      inlineData: {
        data: image.data,
        mimeType: image.mimeType
      }
    });
  }

  return await ai.models.generateContent({
    model,
    contents: [
      ...history,
      { role: 'user', parts }
    ],
    config: {
      tools
    }
  });
}

export async function generateImage(prompt: string): Promise<string | null> {
  try {
    const response = await ai.models.generateContent({
      model: MODELS.IMAGE,
      contents: [{ parts: [{ text: prompt }] }],
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return `data:image/png;base64,${part.inlineData.data}`;
      }
    }
    return null;
  } catch (error) {
    console.error("Image generation failed:", error);
    return null;
  }
}
