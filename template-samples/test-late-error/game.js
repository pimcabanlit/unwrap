// Test fixture: a game that starts fine, then throws inside its own animation
// frame after the first tap. The template must catch it the same way.
export function start(stage, api) {
  const ctx = stage.getContext("2d");
  let raf = 0;
  let broken = false;
  const frame = () => {
    if (broken) throw new Error("this game breaks later on purpose");
    ctx.fillStyle = api.palette.background;
    ctx.fillRect(0, 0, api.width, api.height);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  api.onInput((e) => {
    if (e.type === "down" || e.type === "key") broken = true;
  });
  return () => cancelAnimationFrame(raf);
}
