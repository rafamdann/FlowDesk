// The purposes and subjects the builder offers, per PDF design. Small and
// separate from planPdf.tsx, which is loaded only when a PDF is built.
import type { PlanTheme } from '../../store/streamlineStore'

/** The restaurants' and cafés' lists: every design but DermeVet's and Prime Pet's. */
const FOOD = {
  purposes: ['Humor', 'Artístico', 'Pessoas', 'Interação', 'Culinário', 'Festivo', 'Curiosidade'],
  subjects: ['Comida', 'Bebidas', 'Espaço', 'Combinação'],
}

/** The pet business's, from Prime Pet's December plan; Prime Pet's PDF legend follows this order. */
const PET = {
  purposes: ['Loja', 'Educativo', 'Saúde', 'Produtos', 'Divertido'],
  subjects: ['Espaço', 'Alimentos', 'Produtos', 'Trend', 'Marca', 'Acessórios', 'Reserva'],
}

/** The pet business's designs: DermeVet's own and Prime Pet's. */
const PET_DESIGNS: (PlanTheme | null | undefined)[] = ['dermevet', 'primepet']

export const designLists = (theme: PlanTheme | null | undefined) => (PET_DESIGNS.includes(theme) ? PET : FOOD)
