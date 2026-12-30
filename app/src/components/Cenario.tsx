import { useEffect, useRef, useState } from 'react'
import { useTema } from '../lib/tema'
import { semMovimento } from './movimento'

/**
 * Fundo vivo: mar visto de cima, com ilhas e lagoas, desenhado na placa de vídeo (WebGL).
 * Cada tela olha para um lugar diferente do mapa, e a câmera desliza ao trocar de página.
 * No Painel, as lagoas são as etapas do funil (ver MapaFunil).
 */
export interface Lagoa {
  /** centro e raio em pixels, a partir do canto do cenário */
  x: number
  y: number
  r: number
  /** 0 = em aberto, 1 = ganho, 2 = perdido */
  tipo: number
}
const MAX = 8
let lagoas: Lagoa[] = []
let foco = -1
/** Pede um quadro novo quando o cenário está parado (movimento reduzido ou computador sem placa de vídeo). */
let avisar = () => {}
export const porLagoas = (l: Lagoa[]) => {
  lagoas = l.slice(0, MAX)
  avisar()
}
export const focarLagoa = (i: number) => {
  foco = i
  avisar()
}

const VERTICE = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'
const FRAGMENTO = `
precision highp float;
uniform vec2 tam, cam; uniform vec3 mou; uniform float t, esc, claro, calma, veuS;
uniform vec4 lag[${MAX}]; uniform float luz[${MAX}];
vec2 h2(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy)*2.-1.;}
float h(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
// ruído de gradiente, de -1 a 1
float n(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
  return 1.5*mix(mix(dot(h2(i),f),dot(h2(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(h2(i+vec2(0,1)),f-vec2(0,1)),dot(h2(i+vec2(1,1)),f-vec2(1,1)),u.x),u.y);}
const mat2 M=mat2(.8,.6,-.6,.8);
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p=M*p*2.07+11.7;a*=.5;}return s;}
float chao(vec2 p){return fbm(p*2.6)+.35*abs(n(p*11.))+.16*n(p*34.);}
void main(){
  vec2 px=vec2(gl_FragCoord.x,tam.y-gl_FragCoord.y)/esc;
  vec2 p=px/420.+cam;
  float dobra=fbm(p*1.3+5.);
  // "margem": distância até a beira da água. Negativa dentro, positiva em terra (em pixels).
  float natural=(fbm(p*.62+dobra*.55)+.02)*620.;
  float perto=0., beira=1e4, fundura=0.; vec3 marca=vec3(0.); float foc=0.;
  float tremor=n(px/95.+cam)*.13+n(px/38.+cam*3.)*.045;
  for(int i=0;i<${MAX};i++){
    float r=lag[i].z; if(r<1.) continue;
    float d=length((px-lag[i].xy)*vec2(1.,1.3));
    float m=(d/r-1.+tremor)*r;
    if(m<beira){beira=m;fundura=clamp(-m/r,0.,1.);}
    perto=max(perto,smoothstep(2.3,1.3,d/r));
    float dentro=smoothstep(2.,-14.,m);
    foc=max(foc,luz[i]*dentro);
    if(lag[i].w>1.5) marca+=vec3(.26,-.13,-.15)*dentro;
    else if(lag[i].w>.5) marca+=vec3(-.03,.15,-.03)*dentro;
  }
  float mar=mix(natural,max(natural,34.),perto);
  if(mar<beira){beira=mar;fundura=clamp(-mar/190.,0.,1.);}
  float agua=smoothstep(1.2,-1.2,beira);

  // terra: chão claro de salina com relevo iluminado de lado
  vec2 e=vec2(.0075,0.);
  float c0=chao(p),lx=chao(p+e.xy)-c0,ly=chao(p+e.yx)-c0;
  float sol=clamp(.5-(lx*.8+ly*.9)*2.6,0.,1.);
  float faixa=.5+.5*sin(beira*.17+n(px/60.)*2.2);           // marcas da maré em volta da água
  float umido=smoothstep(60.,0.,beira);
  vec3 terraA=mix(vec3(.060,.135,.175),vec3(.78,.86,.88),claro), terraB=mix(vec3(.270,.420,.490),vec3(.975,.985,.98),claro);
  vec3 terra=mix(terraA,terraB,sol*.72+c0*.22+.08);
  terra=mix(terra,terra*mix(.62,.88,claro),umido*.55);
  terra+=mix(vec3(.05,.075,.085),vec3(.05),claro)*faixa*smoothstep(46.,6.,beira);
  float sal=smoothstep(9.+5.*n(px/17.),1.,beira);           // crosta de sal na beira
  terra=mix(terra,mix(vec3(.62,.76,.81),vec3(1.),claro),sal*(.62+.3*sol));

  // água
  vec2 q=p*13.;
  float o1=n(q+vec2(t*.16,t*.10)+dobra*3.),o2=n(M*q*1.9-vec2(t*.21,-t*.15)),o3=n(q*4.6+vec2(-t*.5,t*.42)+o1);
  float onda=o1*.5+o2*.32+o3*.18;
  vec3 rasa=mix(vec3(.170,.580,.700),vec3(.62,.89,.94),claro), funda=mix(vec3(.016,.205,.300),vec3(.27,.69,.81),claro);
  vec3 mel=mix(rasa,funda,smoothstep(.0,.62,fundura+onda*.05));
  mel+=onda*mix(.055,.05,claro);
  // luz que dança no fundo raso
  float teia=pow(1.-abs(n(q*1.5+vec2(o2,o1)*.7+t*.09)),9.);
  mel+=teia*mix(vec3(.06,.11,.12),vec3(.10),claro)*(1.-smoothstep(.0,.5,fundura));
  // reflexo do sol
  mel+=pow(clamp(onda*.9+.52,0.,1.),9.)*mix(vec3(.55,.75,.8),vec3(.8),claro);
  mel+=marca*mix(1.,.8,claro)*(.75+onda*.4);
  mel+=foc*mix(vec3(.05,.17,.21),vec3(.10,.12,.12),claro);
  // anéis na água onde o mouse passa
  float dm=length(px-mou.xy);
  mel+=mou.z*exp(-dm/75.)*(.07+.10*sin(dm*.16-t*5.))*mix(vec3(.6,1.,1.1),vec3(.8),claro);
  float espuma=smoothstep(5.,0.,abs(beira+6.+3.*sin(t*.8+px.x*.03+px.y*.02)))*(.5+.5*o3);
  mel+=espuma*mix(.20,.28,claro);

  vec3 c=mix(terra,mel,agua);
  // sombras de nuvem passando
  float nuvem=smoothstep(-.05,.38,fbm(p*.8+vec2(-t*.022,t*.010)+40.));
  c*=1.-nuvem*mix(.26,.12,claro);
  c*=mix(.94,1.,claro);
  // véu atrás do título, para ele sempre ser fácil de ler
  float veu=smoothstep(200.,60.,px.y)*smoothstep(760.,180.,px.x)*veuS;
  c=mix(c,mix(vec3(.030,.090,.125),vec3(.90,.955,.97),claro),veu*mix(.5,.8,claro));
  c=mix(c,mix(vec3(.034,.100,.138),vec3(.84,.92,.945),claro),calma);
  c+=(h(gl_FragCoord.xy)-.5)*.012;
  gl_FragColor=vec4(c,1.);
}`

// lugar do mapa de cada tela
const LUGAR: Record<string, [number, number]> = {
  '/': [0, 0], '/conversas': [1.6, 0.5], '/contatos': [3.1, -0.3], '/funil': [4.7, 0.4], '/vendas': [6.2, -0.2],
  '/produtos': [7.8, 0.5], '/tarefas': [9.3, -0.4], '/equipe': [10.9, 0.3], '/relatorios': [12.4, -0.3], '/ajustes': [14, 0.4], '/login': [-2.2, 0.8],
}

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
    const U = { veu: u('veuS'), mou: u('mou'), tam: u('tam'), cam: u('cam'), t: u('t'), esc: u('esc'), claro: u('claro'), calma: u('calma'), lag: u('lag'), luz: u('luz') }

    let calmo = semMovimento()
    // Resolução um pouco menor basta para água, e poupa a placa de vídeo.
    let esc = Math.min(devicePixelRatio, 1.5) * 0.75
    const [cx, cy] = LUGAR[alvo.current.lugar] ?? [0, 0]
    const e = { x: cx, y: cy, calma: alvo.current.calma, claro: document.documentElement.dataset.tema === 'claro' ? 1 : 0 }
    const lag = new Float32Array(MAX * 4), luz = new Float32Array(MAX)
    // mouse sobre a água
    const mou = { x: 0, y: 0, v: 0, alvo: 0 }
    const mexeu = (ev: PointerEvent) => {
      mou.x = ev.clientX
      mou.y = ev.clientY + scrollY
      mou.alvo = 1
    }
    if (!calmo && matchMedia('(hover: hover)').matches) addEventListener('pointermove', mexeu, { passive: true })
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
      for (let i = 0; i < MAX; i++) {
        const l = lagoas[i], j = i * 4
        if (l) {
          if (lag[j + 2] < 2) [lag[j], lag[j + 1]] = [l.x, l.y]
          lag[j] += (l.x - lag[j]) * (tudo ? 1 : 0.2)
          lag[j + 1] += (l.y - lag[j + 1]) * (tudo ? 1 : 0.2)
          lag[j + 3] = l.tipo
        }
        lag[j + 2] += ((l?.r ?? 0) - lag[j + 2]) * k
        luz[i] += ((i === foco ? 1 : 0) - luz[i]) * (tudo ? 1 : 0.16)
      }
      mou.v += (mou.alvo - mou.v) * 0.08
      mou.alvo *= 0.95
      gl.uniform3f(U.mou, mou.x, mou.y, mou.v)
      gl.uniform2f(U.tam, cv.width, cv.height)
      gl.uniform2f(U.cam, e.x + 7.3, e.y + 2.1)
      gl.uniform1f(U.veu, alvo.current.lugar === '/login' ? 0 : 1)
      gl.uniform1f(U.t, calmo ? 20 : agora / 1000)
      gl.uniform1f(U.esc, esc)
      gl.uniform1f(U.claro, e.claro)
      gl.uniform1f(U.calma, e.calma)
      gl.uniform4fv(U.lag, lag)
      gl.uniform1fv(U.luz, luz)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    let pedido = 0
    const parado = () => {
      cancelAnimationFrame(pedido)
      pedido = requestAnimationFrame((a) => pintar(a, true))
    }
    const laco = (agora: number) => {
      quadro = requestAnimationFrame(laco)
      const passo = agora - ultimo
      // 30 quadros por segundo bastam; com janela aberta por cima, para.
      if (passo < 30 || !visivel || document.hidden || document.querySelector('[aria-modal]')) return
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
