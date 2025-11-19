import { GoogleGenAI, Modality } from "@google/genai";

// Initialize the client
// The API key is guaranteed to be in process.env.API_KEY
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const IMAGE_MODEL_NAME = 'gemini-2.5-flash-image';
const TEXT_MODEL_NAME = 'gemini-2.5-flash';

/**
 * Generates an image based on a text prompt and an input image (sketch/base64).
 * 
 * @param prompt - The text description of the desired output.
 * @param imageBase64 - The base64 encoded string of the source image (from canvas).
 * @returns A promise resolving to the base64 data URL of the generated image.
 */
export const generateImageFromSketch = async (
  prompt: string,
  imageBase64: string
): Promise<string | null> => {
  try {
    // Extract mime type from the base64 string (e.g. data:image/jpeg;base64,...)
    const mimeMatch = imageBase64.match(/^data:(image\/[a-z]+);base64,/);
    const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg'; // Default to jpeg if not found

    // Clean the base64 string (remove the data URI prefix)
    const cleanBase64 = imageBase64.replace(/^data:image\/[a-z]+;base64,/, '');

    const response = await ai.models.generateContent({
      model: IMAGE_MODEL_NAME,
      contents: {
        parts: [
          {
            text: prompt || "Enhance this sketch into a high quality image.",
          },
          {
            inlineData: {
              data: cleanBase64,
              mimeType: mimeType,
            },
          },
        ],
      },
      config: {
        responseModalities: [Modality.IMAGE],
      },
    });

    // Extract the image from the response
    const parts = response.candidates?.[0]?.content?.parts;
    if (parts) {
      for (const part of parts) {
        if (part.inlineData && part.inlineData.data) {
          return `data:image/png;base64,${part.inlineData.data}`;
        }
      }
    }

    console.warn("No image data found in response parts");
    return null;

  } catch (error) {
    console.error("Error generating image with Gemini:", error);
    throw error;
  }
};

/**
 * Generates a text prompt suggestion based on the provided sketch.
 * Uses gemini-2.5-flash (multimodal text model).
 */
export const generatePromptSuggestion = async (imageBase64: string): Promise<string | null> => {
  try {
     const mimeMatch = imageBase64.match(/^data:(image\/[a-z]+);base64,/);
     const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
     const cleanBase64 = imageBase64.replace(/^data:image\/[a-z]+;base64,/, '');

     const response = await ai.models.generateContent({
         model: TEXT_MODEL_NAME,
         contents: {
             parts: [
                 { text: "Describe this sketch briefly and creatively to be used as a prompt for an image generator. Focus on the main subject, potential style, and mood. Output ONLY the prompt text." },
                 {
                     inlineData: {
                         data: cleanBase64,
                         mimeType: mimeType
                     }
                 }
             ]
         }
     });

     return response.text || null;
  } catch (error) {
      console.error("Error generating prompt suggestion:", error);
      throw error;
  }
}

/**
 * Generates a simple line art guide for tracing.
 */
export const generateSketchGuide = async (userRequest: string): Promise<string | null> => {
  try {
    const prompt = `Create a simple, minimalist, very thin-line black and white sketch of: ${userRequest}. 
    It should be designed as a beginner's drawing guide or tracing template. 
    Pure white background. High contrast line art only. No shading.`;

    const response = await ai.models.generateContent({
      model: IMAGE_MODEL_NAME,
      contents: {
        parts: [{ text: prompt }],
      },
      config: {
        responseModalities: [Modality.IMAGE],
      },
    });

    const parts = response.candidates?.[0]?.content?.parts;
    if (parts) {
      for (const part of parts) {
        if (part.inlineData && part.inlineData.data) {
          return `data:image/png;base64,${part.inlineData.data}`;
        }
      }
    }
    return null;
  } catch (error) {
    console.error("Error generating sketch guide:", error);
    throw error;
  }
};
