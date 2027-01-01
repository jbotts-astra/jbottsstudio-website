// Reused directly from TTR's existing procedural worker art.
const R=2;
function canvasV(w,h){const c=document.createElement('canvas');c.width=w*R;c.height=h*R;const ctx=c.getContext('2d');ctx.scale(R,R);ctx.lineJoin='round';ctx.lineCap='round';return [c,ctx];}
function radialGlow(ctx,x,y,r,color,alpha){const n=parseInt(color.slice(1),16),rgb=[n>>16&255,n>>8&255,n&255].join(',');const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,`rgba(${rgb},${alpha})`);g.addColorStop(.45,`rgba(${rgb},${alpha*.35})`);g.addColorStop(1,`rgba(${rgb},0)`);ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);}
export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}
export function paintWorker() {
  const w = 72;
  const h = 96;
  const [c, ctx] = canvasV(w, h);
  // ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(38, h - 4, 20, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // boots
  ctx.fillStyle = '#2a1d14';
  roundRect(ctx, 26, h - 14, 12, 9, 3);
  ctx.fill();
  roundRect(ctx, 40, h - 14, 13, 9, 3);
  ctx.fill();
  // trousers
  ctx.fillStyle = '#2c3e66';
  ctx.fillRect(28, 60, 9, 24);
  ctx.fillRect(41, 60, 9, 24);
  ctx.fillStyle = '#22314f';
  ctx.fillRect(28, 60, 22, 6);
  // torso: shirt + hi-vis vest
  ctx.fillStyle = '#3c5a8f';
  roundRect(ctx, 24, 34, 30, 30, 6);
  ctx.fill();
  ctx.fillStyle = '#ff8a1e';
  roundRect(ctx, 26, 35, 26, 27, 5);
  ctx.fill();
  ctx.fillStyle = '#3c5a8f';
  ctx.fillRect(36, 35, 6, 27);
  ctx.fillStyle = '#e9f1f5';
  ctx.fillRect(26, 50, 10, 3);
  ctx.fillRect(42, 50, 10, 3);
  // arms reaching forward (left) to the pick handle
  ctx.strokeStyle = '#3c5a8f';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(30, 40);
  ctx.lineTo(18, 46);
  ctx.moveTo(48, 40);
  ctx.lineTo(24, 50);
  ctx.stroke();
  ctx.fillStyle = '#e0a77c';
  ctx.beginPath();
  ctx.arc(17, 47, 3.6, 0, Math.PI * 2);
  ctx.arc(23, 51, 3.6, 0, Math.PI * 2);
  ctx.fill();
  // pick: handle across the hands, head up front
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(30, 60);
  ctx.lineTo(10, 30);
  ctx.stroke();
  ctx.strokeStyle = '#b9c2cc';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(2, 36);
  ctx.quadraticCurveTo(10, 26, 22, 24);
  ctx.stroke();
  // head
  ctx.fillStyle = '#e0a77c';
  ctx.beginPath();
  ctx.arc(38, 26, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1b1410';
  ctx.fillRect(32, 25, 2.4, 2.6);
  // hard hat + headlamp
  ctx.fillStyle = '#f2c230';
  ctx.beginPath();
  ctx.arc(38, 22, 10.5, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(25, 20, 26, 4);
  ctx.fillStyle = '#c99a12';
  ctx.fillRect(37, 12, 3, 10);
  ctx.fillStyle = '#20242a';
  roundRect(ctx, 26, 15, 6, 5, 1.5);
  ctx.fill();
  radialGlow(ctx, 27, 17.5, 7, '#fff1b0', 0.9);
  return c;
}
