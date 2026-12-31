import { defineLang } from "../dsl/index.ts";

export default defineLang(
  {
    name: "plain",
    aliases: ["text", "txt", "plaintext"],
    group: "shell",
    extensions: ["txt"],
  },
  (g) => {
    g.mode("root");
  },
);
