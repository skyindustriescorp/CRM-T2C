import { Botao, BotaoTema } from '../components/ui'
import { LogoSalve } from '../components/Marca'
import { Vidro } from '../components/vidro'
import { Cenario } from '../components/Cenario'
import { useAuth } from '../lib/auth'
import { irPara } from '../lib/endereco'

/** Tela simples para endereço errado ou empresa suspensa. */
export function Aviso({ titulo, texto, sair }: { titulo: string; texto: string; sair?: boolean }) {
  const auth = useAuth()
  return (
    <div className="cenario-cheio relative min-h-dvh flex items-center justify-center p-6">
      <Cenario lugar="/login" />
      <BotaoTema className="absolute top-6 right-6" />
      <Vidro className="vidro-cheio relative w-full max-w-md rounded-cx p-7">
        <LogoSalve className="h-9 w-auto mb-8" />
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">{titulo}</h1>
        <p className="text-sm text-fraco mt-2">{texto}</p>
        <div className="flex gap-2 mt-6">
          {sair && <Botao onClick={auth.sair}>Sair</Botao>}
          <Botao variante="primario" onClick={() => irPara(null)}>Ir para a página inicial</Botao>
        </div>
      </Vidro>
    </div>
  )
}
