require("dotenv").config({ path: "../.env" });

import express, { Request, Response } from "express";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { getSystemPrompt } from "./conditional-prompts/SystemPrompts";
import { customPrompt } from "./conditional-prompts/customPrompt";
import { getBasePromptForNextjs } from "./conditional-prompts/nextjsUserPrompt";
import { uiPrompts } from "./conditional-prompts/UiPrompts";
import { getBasePromptForReact } from "./conditional-prompts/reactUserPrompt";
import { ContentTypes } from "./types";
import cors from "cors";

const app = express();
app.use(express.json());
app.use(cors());

const GEMINI_API_KEY = process.env.GEMINI_API_KEY!;
const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);

// Models to try in order of preference
const MODELS = ["gemini-3-flash-preview", "gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash-lite"];

// Retry helper: tries each model, retries on 503/429 with backoff
async function callWithRetry(fn: (modelName: string) => Promise<any>, maxRetries = 5): Promise<any> {
  for (const modelName of MODELS) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        console.log(`Trying ${modelName} (attempt ${attempt}/${maxRetries})...`);
        return await fn(modelName);
      } catch (error: any) {
        const msg = error.message || "";
        const is503 = msg.includes("503") || msg.includes("Service Unavailable");
        const is429 = msg.includes("429") || msg.includes("Too Many Requests");
        
        if (is503 && attempt < maxRetries) {
          const delay = attempt * 3000; // 3s, 6s, 9s, 12s...
          console.log(`503 - Server busy. Retrying in ${delay / 1000}s...`);
          await new Promise(r => setTimeout(r, delay));
          continue;
        }
        if (is429) {
          console.log(`429 - Rate limited on ${modelName}. Trying next model...`);
          break; // try next model
        }
        throw error; // unknown error, don't retry
      }
    }
  }
  throw new Error("All models failed. Please try again later.");
}


app.post("/api/template", async (req: Request, res: Response) => {
  try {
    const { userPrompt } = req.body;
    const basePromptForReact = getBasePromptForReact(userPrompt);
    const basePromptForNextjs = getBasePromptForNextjs(userPrompt);

    const response = await callWithRetry(async (modelName) => {
      const model = genAI.getGenerativeModel({ model: modelName });
      return model.generateContent(
        `Determine framework for: ${userPrompt}. Reply only with 'react' or 'nextjs' again telling you no extra words like - "okay, then, etc..." only reply with either its react or next in lowercase`,
      );
    });

    const answer = response.response.text().trim();
    console.log(answer);

    if (
      answer == "react" ||
      answer == "react.js" ||
      answer == "reactjs" ||
      answer == "react js"
    ) {
      res.json({
        framework: "React",
        prompts: [basePromptForReact],
        uiPrompt: uiPrompts.reactUiPrompt,
      });
    } else if (
      answer == "next" ||
      answer == "nextjs" ||
      answer == "next.js" ||
      answer == "next js"
    ) {
      res.json({
        framework: "Nextjs",
        prompts: [basePromptForNextjs],
        uiPrompt: uiPrompts.nextjsUiPrompt,
      });
    } else {
      res.status(400).json({ error: "Invalid framework specified." });
    }
  } catch (error: any) {
    console.error("Error in /api/template:", error.message || error);
    res.status(500).json({ error: error.message || "Internal server error" });
  }
});

app.post("/api/chat", async (req: Request, res: Response) => {
  try {
    const systemPrompt = getSystemPrompt();
    const { message } = req.body;
    const userMessage = message[0];
    const actualPrompt = userMessage?.rawMessage || "";
    const projectFiles = userMessage?.message1 || "";
    const designGuidelines = userMessage?.message2 || "";
    const breifUserPrompt = userMessage?.message3 || "";

    const prompt = [
      `${systemPrompt}`,
      `${projectFiles}`,
      `${designGuidelines}`,
      `${customPrompt.cs1}`,
      `${breifUserPrompt}`,
      `${actualPrompt}`,
      `${customPrompt.cs2}`,
    ].join("\n");

    const result = await callWithRetry(async (modelName) => {
      const model = genAI.getGenerativeModel({
        model: modelName,
        generationConfig: {
          maxOutputTokens: 65536,
          temperature: 0.7,
        },
      });
      return model.generateContentStream(prompt);
    });

    let fullOutput = "";
    for await (const chunk of result.stream) {
      fullOutput += chunk.text();
      console.log(chunk.text());
    }

    res.json({ aiOutput: fullOutput });
  } catch (error) {
    res.status(500).json({ error: "Internal server error" });
    console.error(error);
    return;
  }
});

app.listen(8080);
