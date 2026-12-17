---
name: thinking-viewer
description: Open and drive the Thinking Chain Viewer UI when the user asks to view, inspect, or search model thinking chains, tool calls, or injected system prompts for the current or past Antigravity conversations.
---

# Thinking Chain Viewer

Use the `viewer` MCP server tool `open_thinking_viewer` whenever the user wants to inspect the model's thinking chain (`thinking`), tool calls, or injected system prompts/rules.

## Usage

- Call `open_thinking_viewer` with `{}` to open the most recently active conversation (and browse all conversations in the sidebar/switcher).
- If the user specifically asks for the **current** conversation and you know its conversation ID (for example from the `brain/<conversation-id>` artifact path in your environment), pass `{"conversationId": "<conversation-id>"}`.
- The viewer automatically opens in the side pane (`aux_pane`) when available and is also accessible full-page from the left sidebar (`global`).
- After calling `open_thinking_viewer`, briefly tell the user the viewer is open in the side pane (or summarize what was loaded) without duplicating the entire thinking log into chat.
