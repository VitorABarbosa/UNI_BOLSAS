'use client';

import { useActionState, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useAcao } from '@/hooks/useAcao';
import { sairDosOutrosAparelhos, trocarSenhaDoPainel, type RespostaSeguranca } from '@/app/admin/_actions/seguranca';
import { botao } from './ui';

function Resposta({ r }: { r: RespostaSeguranca | null }) {
  if (!r) return null;
  return (
    <p role="status" className={`text-sm ${r.ok ? 'text-green-700' : 'text-red-700'}`}>
      {r.texto}
    </p>
  );
}

export function TrocarSenha({ email }: { email: string }) {
  const [r, acao, pendente] = useActionState(trocarSenhaDoPainel, null);
  const [ver, setVer] = useState(false);
  const campo = (name: string, rotulo: string, ac: string) => (
    <label className="block text-[13px] text-stone-600">
      {rotulo}
      <input name={name} type={ver ? 'text' : 'password'} autoComplete={ac} required className="mt-1 block h-11 w-full rounded-lg bg-white px-3 text-base text-ink ring-1 ring-stone-300 md:text-sm" />
    </label>
  );
  return (
    <form action={acao} className="max-w-sm space-y-3">
      {/* Para o gerenciador de senhas saber de qual conta é. */}
      <input type="text" name="email" autoComplete="username" defaultValue={email} readOnly hidden />
      {campo('atual', 'Senha atual', 'current-password')}
      {campo('nova', 'Senha nova (8 ou mais, com letras e números)', 'new-password')}
      {campo('repetir', 'Repita a senha nova', 'new-password')}
      <button type="button" onClick={() => setVer((v) => !v)} className="flex items-center gap-1.5 py-1 text-[13px] text-stone-600 hover:text-ink">
        {ver ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />} {ver ? 'Esconder as senhas' : 'Mostrar as senhas'}
      </button>
      <Resposta r={r} />
      <button type="submit" disabled={pendente} className={botao.principal}>
        {pendente ? 'Trocando…' : 'Trocar senha'}
      </button>
    </form>
  );
}

export function SairDosOutros() {
  const [pendente, start] = useAcao();
  const [r, setR] = useState<RespostaSeguranca | null>(null);
  return (
    <div className="space-y-3">
      <button type="button" disabled={pendente} className={botao.secundario} onClick={() => start(async () => setR(await sairDosOutrosAparelhos()))}>
        {pendente ? 'Encerrando…' : 'Sair dos outros aparelhos'}
      </button>
      <Resposta r={r} />
    </div>
  );
}
