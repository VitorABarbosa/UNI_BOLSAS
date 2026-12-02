import { AdminShell } from '@/components/admin/shell/AdminShell';

/**
 * Aparece na hora em que se toca numa aba do painel, enquanto a página busca
 * os dados. Sem isto o clique parecia não ter funcionado até tudo chegar.
 */
export default function CarregandoPainel() {
  return (
    <AdminShell user={{ email: '' }} title="Carregando…">
      <div className="animate-pulse space-y-5 p-4 md:p-6" aria-busy="true" aria-label="Carregando">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-28 rounded-lg border border-whisper bg-white/70" />
          ))}
        </div>
        <div className="h-64 rounded-lg border border-whisper bg-white/70" />
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="h-48 rounded-lg border border-whisper bg-white/70" />
          <div className="h-48 rounded-lg border border-whisper bg-white/70" />
        </div>
      </div>
    </AdminShell>
  );
}
