// Test fixture: a game that throws as soon as it starts. The template must show
// the rest of the gift with the letter open, not a blank page.
export function start(stage, api) {
  const ctx = stage.getContext("2d");
  ctx.fillStyle = api.palette.background;
  ctx.fillRect(0, 0, api.width, api.height);
  throw new Error("this game breaks on purpose");
}
