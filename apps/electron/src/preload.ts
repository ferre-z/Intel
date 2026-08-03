import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("api", {
  get: (path: string) => ipcRenderer.invoke("api:get", path),
  post: (path: string, body: unknown) => ipcRenderer.invoke("api:post", path, body),
  on: (event: string, cb: (...args: unknown[]) => void) => {
    ipcRenderer.on(event, (_e, ...args) => cb(...args));
  },
});