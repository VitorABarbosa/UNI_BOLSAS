import { SEM_IE } from '@/lib/contas/regras';

/** O campo da Inscrição Estadual, com a dica e o jeito de dizer "não tem". */
export const DICA_IE = 'Só os números. Se a empresa tem, a nota fiscal só sai com ela.';

/** "A empresa não tem Inscrição Estadual": sem marcar isto, o campo é obrigatório. */
export function SemInscricao({ ie, mudar }: { ie: string; mudar: (ie: string) => void }) {
  return (
    <label className="uni-conta-aceite">
      <input type="checkbox" checked={ie === SEM_IE} onChange={(e) => mudar(e.target.checked ? SEM_IE : '')} />
      <span>A empresa não tem Inscrição Estadual</span>
    </label>
  );
}
