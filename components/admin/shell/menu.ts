import { BarChart3, FileSpreadsheet, Home, Link2, Package, Percent, PlugZap, Receipt, ShieldCheck, ShoppingBag, Tag, Users, Wallet } from 'lucide-react';

/** O menu do painel, em grupos: o dia a dia (vendas) primeiro. */
export const GRUPOS = [
  {
    titulo: 'Vendas',
    itens: [
      { href: '/admin', label: 'Início', icon: Home, exact: true },
      { href: '/admin/pedidos', label: 'Pedidos', icon: Receipt, exact: false },
      { href: '/admin/links', label: 'Links de pagamento', icon: Link2, exact: false },
      { href: '/admin/clientes', label: 'Clientes', icon: Users, exact: false },
      { href: '/admin/financeiro', label: 'Financeiro', icon: Wallet, exact: false },
    ],
  },
  {
    titulo: 'Catálogo',
    itens: [
      { href: '/admin/produtos', label: 'Produtos', icon: Package, exact: false },
      { href: '/admin/categorias', label: 'Categorias', icon: Tag, exact: false },
      { href: '/admin/campanhas', label: 'Campanhas', icon: Percent, exact: false },
      { href: '/admin/importar', label: 'Importar planilha', icon: FileSpreadsheet, exact: false },
    ],
  },
  {
    titulo: 'Loja',
    itens: [
      { href: '/admin/dados', label: 'Visitas do site', icon: BarChart3, exact: false },
      { href: '/admin/shopee', label: 'Shopee', icon: ShoppingBag, exact: false },
      { href: '/admin/integracoes', label: 'Integrações', icon: PlugZap, exact: false },
      { href: '/admin/seguranca', label: 'Conta e segurança', icon: ShieldCheck, exact: false },
    ],
  },
] as const;

/** As abas fixas do celular: o que se usa todo dia. */
export const ABAS = [
  { href: '/admin', label: 'Início', icon: Home, exact: true },
  { href: '/admin/pedidos', label: 'Pedidos', icon: Receipt, exact: false },
  { href: '/admin/produtos', label: 'Produtos', icon: Package, exact: false },
  { href: '/admin/financeiro', label: 'Financeiro', icon: Wallet, exact: false },
] as const;
