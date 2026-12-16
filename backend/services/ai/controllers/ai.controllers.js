import { AIMessage, HumanMessage } from "@langchain/core/messages";
import { graph } from "../graph/graph.js";

const buildHistory = (history) => {
  if (!Array.isArray(history)) {
    return [];
  }

  const recents = history.slice(-6);

  return recents
    .filter(
      (recent) =>
        typeof recent?.content === "string" &&
        recent.content.trim() &&
        (recent.role === "user" || recent.role === "assistant"),
    )
    .map((message) => {
      if (message.role === "user") {
        return new HumanMessage(message.content);
      }

      return new AIMessage(message.content);
    });
};

const sendEvent = (res, type, data) => {
  if (res.writableEnded || res.destroyed) {
    return false;
  }

  try {
    res.write(`event: ${type}\n`);
    res.write(`data: ${JSON.stringify(data ?? {})}\n\n`);
    return true;
  } catch (error) {
    console.error(`SSE error: ${error}`);
    return false;
  }
};

// Tool results come back as ToolMessage objects whose .content is a JSON string
const parseToolContent = (raw) => {
  if (typeof raw !== "string") {
    return raw ?? null;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export const chat = async (req, res) => {
  let disconnected = false;

  try {
    const { projectId, message, history = [] } = req.body;
    const userId = req.headers["x-user-id"];

    if (!userId) {
      return res.status(401).json({ message: "userId is required to use AI chat" });
    }

    if (!projectId) {
      return res.status(400).json({ message: "projectId not found" });
    }

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ message: "Message not found" });
    }

    // FIX: one call with a plain object. res.setHeaders() needs a Headers/Map,
    // and res.setHeader() needs (name, value), so the old calls threw.
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders?.();

    res.once("close", () => {
      disconnected = true;
      console.log("AI CLIENT DISCONNECTED");
    });

    sendEvent(res, "start", { success: true, message: "AI started" });

    const graphData = graph({ projectId, userId });
    const messages = buildHistory(history);
    messages.push(new HumanMessage(message.trim()));

    const stream = await graphData.stream(
      { messages },
      { streamMode: "updates", recursionLimit: 40 },
    );

    let finalMessage = "";

    for await (const chunk of stream) {
      if (disconnected || res.writableEnded) {
        break;
      }

      if (chunk?.agent) {
        const agentMessages = chunk.agent.messages || [];
        const lastMessage = agentMessages[agentMessages.length - 1];
        if (!lastMessage) {
          continue;
        }

        if (Array.isArray(lastMessage.tool_calls) && lastMessage.tool_calls.length) {
          for (const call of lastMessage.tool_calls) {
            sendEvent(res, "tool_start", { tool: call.name, args: call.args || {} });
          }
          continue;
        }

        let content = "";
        if (typeof lastMessage.content === "string") {
          content = lastMessage.content;
        } else if (Array.isArray(lastMessage.content)) {
          content = lastMessage.content
            .filter((item) => item.type === "text")
            .map((item) => item.text)
            .join("");
        }

        if (content) {
          finalMessage = content;
          sendEvent(res, "message", { content });
        }
      }

      if (chunk?.tools) {
        const toolMessages = chunk.tools.messages || [];
        for (const toolMessage of toolMessages) {
          // FIX: the string is in toolMessage.content, not toolMessage itself
          const raw = toolMessage.content;
          const result = parseToolContent(raw);

          if (result?.operation) {
            sendEvent(res, result.operation, result);
            continue;
          }

          sendEvent(res, "tool_result", {
            tool: toolMessage.name,
            result: result ?? raw,
          });
        }
      }
    }

    if (!disconnected) {
      sendEvent(res, "done", { success: true, message: finalMessage || "done" });
    }
    if (!res.writableEnded) {
      res.end();
    }
    // FIX: removed the code that used to sit after the try/catch. It referenced
    // `error` outside the catch block and threw after every successful request.
  } catch (error) {
    console.log("AI stream error", error);
    if (disconnected) {
      return;
    }

    // Failed before the stream started: a normal JSON error still works
    if (!res.headersSent) {
      return res.status(500).json({
        success: false,
        message: error?.message || "AI request failed",
      });
    }

    // FIX: was res.headersSend (typo), so this never ran
    sendEvent(res, "error", {
      success: false,
      message: error?.message || "AI request failed",
    });

    if (!res.writableEnded) {
      res.end();
    }
  }
};
