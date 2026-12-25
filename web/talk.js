// A line to the server at `path`. On our public page the server is not where the page is.
// Resolves when the server is ready to listen, or to nothing if it could not start.
// onEnd is called once, with { done } when the server has finished or { error }.
export async function openLine({ path, onMessage, onEnd }) {
  const socket = new WebSocket((document.body.dataset.voice ?? location.origin).replace("http", "ws") + path);
  let over = false;
  const ready = await new Promise((resolve) => {
    const end = (result) => {
      if (over) return;
      over = true;
      socket.close();
      onEnd(result);
      resolve(false);
    };
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.type === "ready") resolve(true);
      else if (message.type === "done") end({ done: message });
      else if (message.type === "error") end({ error: message.message });
      else onMessage(message);
    };
    socket.onclose = () => end({ error: "The line to Dadi dropped. Try again, or play without talking." });
  });
  if (!ready) return null;
  const send = (data) => socket.readyState === WebSocket.OPEN && socket.send(data);
  return { hear: send, tell: (note) => send(JSON.stringify(note)), stop: () => send("stop") };
}

export const micTrouble = ({ name, message }) => (["NotAllowedError", "NotFoundError"].includes(name) ? "No microphone. Allow it in the address bar, then try again." : message);
