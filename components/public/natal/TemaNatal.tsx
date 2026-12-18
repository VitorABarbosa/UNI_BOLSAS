'use client';

import { useEffect } from 'react';
import { useNatal } from '@/lib/sazonal';

/** Liga o tema de Natal no site inteiro (marca o <html>); some sozinho depois do dia 26. */
export function TemaNatal() {
  const natal = useNatal();
  useEffect(() => {
    if (!natal) return;
    document.documentElement.dataset.tema = 'natal';
    return () => {
      delete document.documentElement.dataset.tema;
    };
  }, [natal]);
  return null;
}
