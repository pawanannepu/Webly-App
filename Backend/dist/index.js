"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __asyncValues = (this && this.__asyncValues) || function (o) {
    if (!Symbol.asyncIterator) throw new TypeError("Symbol.asyncIterator is not defined.");
    var m = o[Symbol.asyncIterator], i;
    return m ? m.call(o) : (o = typeof __values === "function" ? __values(o) : o[Symbol.iterator](), i = {}, verb("next"), verb("throw"), verb("return"), i[Symbol.asyncIterator] = function () { return this; }, i);
    function verb(n) { i[n] = o[n] && function (v) { return new Promise(function (resolve, reject) { v = o[n](v), settle(resolve, reject, v.done, v.value); }); }; }
    function settle(resolve, reject, d, v) { Promise.resolve(v).then(function(v) { resolve({ value: v, done: d }); }, reject); }
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv").config({ path: "../.env" });
const express_1 = __importDefault(require("express"));
const generative_ai_1 = require("@google/generative-ai");
const SystemPrompts_1 = require("./conditional-prompts/SystemPrompts");
const customPrompt_1 = require("./conditional-prompts/customPrompt");
const nextjsUserPrompt_1 = require("./conditional-prompts/nextjsUserPrompt");
const UiPrompts_1 = require("./conditional-prompts/UiPrompts");
const reactUserPrompt_1 = require("./conditional-prompts/reactUserPrompt");
const cors_1 = __importDefault(require("cors"));
const app = (0, express_1.default)();
app.use(express_1.default.json());
app.use((0, cors_1.default)());
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const genAI = new generative_ai_1.GoogleGenerativeAI(GEMINI_API_KEY);
// Models to try in order of preference
const MODELS = ["gemini-3-flash-preview", "gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash-lite"];
// Retry helper: tries each model, retries on 503/429 with backoff
function callWithRetry(fn_1) {
    return __awaiter(this, arguments, void 0, function* (fn, maxRetries = 5) {
        for (const modelName of MODELS) {
            for (let attempt = 1; attempt <= maxRetries; attempt++) {
                try {
                    console.log(`Trying ${modelName} (attempt ${attempt}/${maxRetries})...`);
                    return yield fn(modelName);
                }
                catch (error) {
                    const msg = error.message || "";
                    const is503 = msg.includes("503") || msg.includes("Service Unavailable");
                    const is429 = msg.includes("429") || msg.includes("Too Many Requests");
                    if (is503 && attempt < maxRetries) {
                        const delay = attempt * 3000; // 3s, 6s, 9s, 12s...
                        console.log(`503 - Server busy. Retrying in ${delay / 1000}s...`);
                        yield new Promise(r => setTimeout(r, delay));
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
    });
}
app.post("/api/template", (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { userPrompt } = req.body;
        const basePromptForReact = (0, reactUserPrompt_1.getBasePromptForReact)(userPrompt);
        const basePromptForNextjs = (0, nextjsUserPrompt_1.getBasePromptForNextjs)(userPrompt);
        const response = yield callWithRetry((modelName) => __awaiter(void 0, void 0, void 0, function* () {
            const model = genAI.getGenerativeModel({ model: modelName });
            return model.generateContent(`Determine framework for: ${userPrompt}. Reply only with 'react' or 'nextjs' again telling you no extra words like - "okay, then, etc..." only reply with either its react or next in lowercase`);
        }));
        const answer = response.response.text().trim();
        console.log(answer);
        if (answer == "react" ||
            answer == "react.js" ||
            answer == "reactjs" ||
            answer == "react js") {
            res.json({
                framework: "React",
                prompts: [basePromptForReact],
                uiPrompt: UiPrompts_1.uiPrompts.reactUiPrompt,
            });
        }
        else if (answer == "next" ||
            answer == "nextjs" ||
            answer == "next.js" ||
            answer == "next js") {
            res.json({
                framework: "Nextjs",
                prompts: [basePromptForNextjs],
                uiPrompt: UiPrompts_1.uiPrompts.nextjsUiPrompt,
            });
        }
        else {
            res.status(400).json({ error: "Invalid framework specified." });
        }
    }
    catch (error) {
        console.error("Error in /api/template:", error.message || error);
        res.status(500).json({ error: error.message || "Internal server error" });
    }
}));
app.post("/api/chat", (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, e_1, _b, _c;
    try {
        const systemPrompt = (0, SystemPrompts_1.getSystemPrompt)();
        const { message } = req.body;
        const userMessage = message[0];
        const actualPrompt = (userMessage === null || userMessage === void 0 ? void 0 : userMessage.rawMessage) || "";
        const projectFiles = (userMessage === null || userMessage === void 0 ? void 0 : userMessage.message1) || "";
        const designGuidelines = (userMessage === null || userMessage === void 0 ? void 0 : userMessage.message2) || "";
        const breifUserPrompt = (userMessage === null || userMessage === void 0 ? void 0 : userMessage.message3) || "";
        const prompt = [
            `${systemPrompt}`,
            `${projectFiles}`,
            `${designGuidelines}`,
            `${customPrompt_1.customPrompt.cs1}`,
            `${breifUserPrompt}`,
            `${actualPrompt}`,
            `${customPrompt_1.customPrompt.cs2}`,
        ].join("\n");
        const result = yield callWithRetry((modelName) => __awaiter(void 0, void 0, void 0, function* () {
            const model = genAI.getGenerativeModel({
                model: modelName,
                generationConfig: {
                    maxOutputTokens: 65536,
                    temperature: 0.7,
                },
            });
            return model.generateContentStream(prompt);
        }));
        let fullOutput = "";
        try {
            for (var _d = true, _e = __asyncValues(result.stream), _f; _f = yield _e.next(), _a = _f.done, !_a; _d = true) {
                _c = _f.value;
                _d = false;
                const chunk = _c;
                fullOutput += chunk.text();
                console.log(chunk.text());
            }
        }
        catch (e_1_1) { e_1 = { error: e_1_1 }; }
        finally {
            try {
                if (!_d && !_a && (_b = _e.return)) yield _b.call(_e);
            }
            finally { if (e_1) throw e_1.error; }
        }
        res.json({ aiOutput: fullOutput });
    }
    catch (error) {
        res.status(500).json({ error: "Internal server error" });
        console.error(error);
        return;
    }
}));
app.listen(8080);
