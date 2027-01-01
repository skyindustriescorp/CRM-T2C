import { useEffect, useRef, useState } from 'react'
import { useTema } from '../lib/tema'
import { semMovimento } from './movimento'

/**
 * Fundo vivo: só água, com ondas largas e lentas e pouco contraste, para não disputar atenção com os dados (WebGL).
 * Ao trocar de página a água desliza um pouco para o lado.
 * No Painel ele fica liso, para a maquete 3D aparecer (ver cena.ts).
 */
/** Pede um quadro novo quando o cenário está parado (movimento reduzido ou computador sem placa de vídeo). */
let avisar = () => {}

const VERTICE = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'
const FRAGMENTO = `
precision highp float;
uniform vec2 tam, cam; uniform vec3 mou; uniform float t, esc, claro, calma;
vec2 h2(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy)*2.-1.;}
float h(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
// ruído de gradiente, de -1 a 1
float n(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
  return 1.5*mix(mix(dot(h2(i),f),dot(h2(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(h2(i+vec2(0,1)),f-vec2(0,1)),dot(h2(i+vec2(1,1)),f-vec2(1,1)),u.x),u.y);}
const mat2 M=mat2(.92,.39,-.39,.92);
// altura da água: ondas largas e lentas, sem espuma nem beira
float mar(vec2 p){
  vec2 q=M*p*vec2(.62,1.25);
  float d=n(q*.55+vec2(t*.018,-t*.012));
  return n(q+d*.9+vec2(t*.030,t*.016))*.66+n(q*2.1+d*1.4-vec2(t*.034,-t*.026))*.20;
}
void main(){
  vec2 px=vec2(gl_FragCoord.x,tam.y-gl_FragCoord.y)/esc;
  vec2 p=px/430.+cam;
  float a=mar(p),e=.035;
  float dx=(mar(p+vec2(e,0.))-a)/e,dy=(mar(p+vec2(0.,e))-a)/e;
  // luz vinda de cima, à esquerda
  float lado=clamp(.5+(dx*.5+dy*.8)*.42,0.,1.);
  float brilho=pow(lado,5.);
  // fundo liso, o mesmo do Painel
  float foco=smoothstep(760.,0.,length((px-vec2(tam.x/esc*.5,40.))*vec2(.62,1.)));
  vec3 c=mix(mix(vec3(.034,.100,.138),vec3(.050,.172,.230),foco),mix(vec3(.835,.915,.940),vec3(.870,.945,.965),foco),claro);
  float forca=(1.-calma);
  c+=(lado-.5)*mix(vec3(.030,.085,.105),vec3(.085,.060,.050),claro)*forca;
  c+=brilho*mix(vec3(.030,.110,.135),vec3(.070,.050,.040),claro)*forca;
  // onda discreta onde o mouse passa
  float dm=length(px-mou.xy);
  c+=mou.z*exp(-dm/90.)*sin(dm*.11-t*3.5)*.022*forca;
  c+=(h(gl_FragCoord.xy)-.5)*.010;
  gl_FragColor=vec4(c,1.);
}`

// trecho da água de cada tela: perto um do outro, para a passagem ser suave
const TELAS = ['/login', '/', '/conversas', '/contatos', '/funil', '/vendas', '/produtos', '/tarefas', '/equipe', '/relatorios', '/ajustes']
const LUGAR: Record<string, [number, number]> = Object.fromEntries(TELAS.map((t, i) => [t, [i * 0.45, 0]]))

export function Cenario({ lugar, calma = 0 }: { lugar: string; calma?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const alvo = useRef({ lugar, calma })
  const [falhou, setFalhou] = useState(false)
  const { tema } = useTema()
  alvo.current = { lugar, calma }

  useEffect(() => {
    const cv = ref.current!
    const gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' })
    if (!gl) return setFalhou(true)
    const prog = gl.createProgram()!
    for (const [tipo, fonte] of [[gl.VERTEX_SHADER, VERTICE], [gl.FRAGMENT_SHADER, FRAGMENTO]] as const) {
      const s = gl.createShader(tipo)!
      gl.shaderSource(s, fonte)
      gl.compileShader(s)
      gl.attachShader(prog, s)
    }
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return setFalhou(true)
    gl.useProgram(prog)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.bindAttribLocation(prog, 0, 'p')
    gl.vertexAttribPointer(gl.getAttribLocation(prog, 'p'), 2, gl.FLOAT, false, 0, 0)
    const u = (n: string) => gl.getUniformLocation(prog, n)
    const U = { mou: u('mou'), tam: u('tam'), cam: u('cam'), t: u('t'), esc: u('esc'), claro: u('claro'), calma: u('calma') }

    let calmo = semMovimento()
    // Resolução um pouco menor basta para água, e poupa a placa de vídeo.
    let esc = Math.min(devicePixelRatio, 1.5) * 0.75
    const [cx, cy] = LUGAR[alvo.current.lugar] ?? [0, 0]
    const e = { x: cx, y: cy, calma: alvo.current.calma, claro: document.documentElement.dataset.tema === 'claro' ? 1 : 0 }
    // mouse sobre a água
    const mou = { x: 0, y: 0, v: 0, alvo: 0 }
    const mexeu = (ev: PointerEvent) => {
      mou.x = ev.clientX
      mou.y = ev.clientY + scrollY
      mou.alvo = 1
    }
    // Felipe (01/01): sem ondas saindo do cursor. Para voltar, descomente a linha abaixo.
    // if (!calmo && matchMedia('(hover: hover)').matches) addEventListener('pointermove', mexeu, { passive: true })
    void mexeu
    let quadro = 0, ultimo = 0, visivel = true, lentos = 0
    const medir = () => {
      cv.width = Math.max(1, Math.round(cv.clientWidth * esc))
      cv.height = Math.max(1, Math.round(cv.clientHeight * esc))
      gl.viewport(0, 0, cv.width, cv.height)
    }
    const pintar = (agora: number, tudo = false) => {
      const k = tudo ? 1 : 0.085
      const [ax, ay] = LUGAR[alvo.current.lugar] ?? [0, 0]
      e.x += (ax - e.x) * k * 0.7
      e.y += (ay - e.y) * k * 0.7
      if (tudo) [e.x, e.y] = [ax, ay]
      e.calma += (alvo.current.calma - e.calma) * k
      e.claro = document.documentElement.dataset.tema === 'claro' ? 1 : 0
      mou.v += (mou.alvo - mou.v) * 0.08
      mou.alvo *= 0.95
      gl.uniform3f(U.mou, mou.x, mou.y, mou.v)
      gl.uniform2f(U.tam, cv.width, cv.height)
      gl.uniform2f(U.cam, e.x + 7.3, e.y + 2.1)
      gl.uniform1f(U.t, calmo ? 20 : agora / 1000)
      gl.uniform1f(U.esc, esc)
      gl.uniform1f(U.claro, e.claro)
      gl.uniform1f(U.calma, e.calma)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    let pedido = 0, tema0: string | undefined
    const parado = () => {
      cancelAnimationFrame(pedido)
      pedido = requestAnimationFrame((a) => pintar(a, true))
    }
    const laco = (agora: number) => {
      quadro = requestAnimationFrame(laco)
      const passo = agora - ultimo
      // 30 quadros por segundo bastam; com janela aberta por cima, para.
      if (passo < 30 || (e.calma > 0.97 && alvo.current.calma === 1 && tema0 === document.documentElement.dataset.tema) || !visivel || document.hidden || document.querySelector('[aria-modal]')) return
      // Computador lento: baixa a resolução até caber no tempo.
      if (passo < 1000) {
        lentos = passo > 48 ? lentos + 1 : Math.max(0, lentos - 1)
        if (lentos > 12) {
          lentos = 0
          if (esc > 0.4) esc *= 0.7
          else {
            // Nem assim: fica como uma foto, nítida, e o resto do sistema segue leve.
            calmo = true
            esc = 0.75
            cancelAnimationFrame(quadro)
            avisar = parado
          }
          medir()
          if (calmo) return pintar(agora, true)
        }
      }
      ultimo = agora
      tema0 = document.documentElement.dataset.tema
      pintar(agora)
    }
    medir()
    if (calmo) {
      avisar = parado
      parado()
    }
    else quadro = requestAnimationFrame(laco)
    const ro = new ResizeObserver(() => {
      medir()
      pintar(performance.now(), true)
    })
    ro.observe(cv)
    const io = new IntersectionObserver(([x]) => (visivel = x.isIntersecting))
    io.observe(cv)
    const perdeu = (ev: Event) => {
      ev.preventDefault()
      setFalhou(true)
    }
    cv.addEventListener('webglcontextlost', perdeu)
    return () => {
      cancelAnimationFrame(quadro)
      cancelAnimationFrame(pedido)
      avisar = () => {}
      removeEventListener('pointermove', mexeu)
      ro.disconnect()
      io.disconnect()
      cv.removeEventListener('webglcontextlost', perdeu)
    }
  }, [])

  useEffect(() => {
    avisar()
  }, [lugar, calma, tema])

  return (
    <div aria-hidden className="cenario">
      {!falhou && <canvas ref={ref} className="size-full block" />}
    </div>
  )
}
