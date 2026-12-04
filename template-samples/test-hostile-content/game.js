// Test fixture: a plain game for the hostile-content check. The content, not the
// game, is what is under test: every string must reach the page as text.
export function start(stage, api) {
  const ctx = stage.getContext("2d");
  let raf = 0;
  const draw = () => {
    ctx.fillStyle = api.palette.background;
    ctx.fillRect(0, 0, api.width, api.height);
    ctx.fillStyle = api.palette.primary;
    ctx.font = `700 16px ${api.fonts.body}`;
    ctx.fillText("Tap to win", 20, 40);
    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
  api.onInput((e) => {
    if (e.type === "down" || e.type === "key") api.won();
  });
  return () => cancelAnimationFrame(raf);
}
