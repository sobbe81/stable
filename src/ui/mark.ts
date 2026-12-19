// The club mark is shared by the interface, flags and signs in the arena.
export const markLines = [
  'M12.5 47.4C18 40.3 14.5 37.9 20.2 28.7C22.5 25 25.7 22.8 26.1 18.9L25 8.5Q30.6 12 32.5 16.8L38 8Q39 13.2 38.2 16.1C51.1 19.7 55.4 32.3 52.3 46C52.2 42.6 50.2 38 47.5 36.3C50.6 44.3 49.5 49.7 45 56.9',
  'M12.5 47.4C12.1 49 14.3 52.4 16.2 52.4L19.6 51.2C21.1 50.8 21.7 47.1 23.9 44.6C28.1 40 36.5 39.9 36.8 32.2',
  'M32.8 39.4C34.2 46 27.1 50.8 25.9 56.7M37.7 20.2C40.2 21.5 46.2 28.9 46 35.1M22.4 32.7L24.6 31.7M15 46.1L16.2 45.4',
]
export const mark = `<svg class="club-mark" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${markLines.map(d=>`<path d="${d}"/>`).join('')}</svg>`

export function emblem(ctx:CanvasRenderingContext2D,x:number,y:number,width:number,color:string) {
  ctx.save()
  ctx.translate(x-width/2,y-width/2)
  ctx.scale(width/64,width/64)
  ctx.strokeStyle=color
  ctx.lineWidth=1.6
  ctx.lineJoin='round'
  ctx.lineCap='round'
  for(const d of markLines) ctx.stroke(new Path2D(d))
  ctx.restore()
}
