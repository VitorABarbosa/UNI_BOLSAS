'use client';

import { LogOut } from 'lucide-react';
import { signOutAction } from '@/app/admin/_actions/auth';

export function SignOutButton() {
  return (
    <form action={signOutAction}>
      <button type="submit" className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-white/75 transition-colors hover:bg-white/[0.06] hover:text-white">
        <LogOut className="h-[18px] w-[18px]" />
        Sair deste aparelho
      </button>
    </form>
  );
}
