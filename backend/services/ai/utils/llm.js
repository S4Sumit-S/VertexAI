import { ChatOpenRouter } from "@langchain/openrouter";

const llm = new ChatOpenRouter({
  model: "deepseek/deepseek-chat",
  // FIX: was 1024. The model writes whole files inside create_file/update_file
  // tool calls; 1024 tokens cut those off partway and broke the tool arguments.
  maxTokens: 8192,
  temperature: 0,
});

export default llm;
