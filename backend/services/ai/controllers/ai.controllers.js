import { AIMessage, HumanMessage } from "@langchain/core/messages";
import { graph } from "../graph/graph.js";

const buildHistory = (history) => {
  if (!Array.isArray(history)) {
    return [];
  }

  const recents = history.slice(-6);

  return recents
    .filter((recent) => recent?.content && (recent.role == "user" || recent.role == "assistant"))
    .map((message) => {
      if (message.role == "user") {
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
    res.write(`event:${type}\n`);
    res.write(`data:${JSON.stringify(data || {})}\n\n`);
    return true;
  } catch (error) {
    console.error(`SSE error: ${error}`);
    return false;
  }
};

export const chat = async (req, res) => {
  let disconnected = false;
  try {
    const { projectId, message, history = [] } = req.body;
    const userId = req.headers["x-user-id"];

    if (!projectId) {
      return res.status(400).json({
        message: "projectId not found",
      });
    }

    if (!message) {
      return res.status(400).json({
        message: "Message not found",
      });
    }

    res.setHeaders({
      "Content-Type": "text/event-stream; charset=utf-8",
    });

    res.setHeader({
      "Cache-Control": "no-cache, no-transform",
    });

    res.setHeader({
      Connection: "keep-alive",
    });

    res.setHeader({
      "X-Accel-Buffering": "no",
    });

    res.flushHeaders?.();

    res.once("close", () => {
      disconnected = true;
      console.log("AI CLIENT DISCONNECTED");
    });

    sendEvent(res, "start", {
      success: true,
      message: "AI started",
    });

    const graphData = graph({ projectId, userId });
    const messages = buildHistory(history);
    messages.push(new HumanMessage(message.trim()));

    const stream = await graphData.stream(
      {
        messages,
      },
      { streamMode: "updates", recursionLimit: 40 },
    );

    let finalMessage = "";
    for await (const chunk of stream) {
      if (disconnected || res.writableEnded) {
        break;
      }

      if (chunk?.agent) {
        const agentMessages = chunk.agent?.messages;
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
        if (typeof lastMessage.content == "string") {
          content = lastMessage.content;
        } else if (Array.isArray(lastMessage.content)) {
          content = lastMessage.content
            .filter((item) => item.type == "text")
            .map((item) => item.text)
            .join("");
        }

        if (content) {
          finalMessage = content;
          sendEvent(res, "message", { content });
        }
      }

      if (chunk.tools) {
        const toolMessages = chunk.tools?.messages || [];
        for (const toolMessage of toolMessages) {
          let result = null;
          try {
            result =
              typeof toolMessage == "string"
                ? JSON.parse(toolMessage.content)
                : toolMessage.content;
          } catch (error) {
            result = null;
          }

          if (result?.operation) {
            sendEvent(res, result.operation, result);
            continue;
          }

          sendEvent(
            res,
            "tool_result",
            typeof toolMessage == "string"
              ? toolMessage.content
              : JSON.stringify(toolMessage.content),
          );
        }
      }
    }

    if (!disconnected && !res.writableEnded) {
      sendEvent(res, "done", { success: true, message: finalMessage || "done" });
    }
    res.end();
  } catch (error) {
    console.log("AI stream error", error);
    if (disconnected) {
      return;
    }

    if (res.headersSend) {
      sendEvent(res, "error", {
        success: false,
        message: error?.message || "AI request failed",
      });
    }

    if (!res.writableEnded) {
      res.end();
    }

    return;
  }

  return res.status(500).json({
    success: false,
    message: error?.message || "AI Request failed",
  });
};
