// The purposes and subjects the builder offers, per PDF design. Small and
// separate from planPdf.tsx, which is loaded only when a PDF is built.
import type { PlanTheme } from '../../store/streamlineStore'

/** The restaurants' and cafés' lists: every design but Prime Pet's. */
const FOOD = {
  purposes: ['Humor', 'Artístico', 'Pessoas', 'Interação', 'Culinário', 'Festivo', 'Curiosidade'],
  subjects: ['Comida', 'Bebidas', 'Espaço', 'Combinação'],
}

/** Prime Pet's, from its December plan; its PDF's legend follows this order. */
const PET = {
  purposes: ['Loja', 'Educativo', 'Saúde', 'Produtos', 'Divertido'],
  subjects: ['Espaço', 'Alimentos', 'Produtos', 'Trend', 'Marca', 'Acessórios', 'Reserva'],
}

export const designLists = (theme: PlanTheme | null | undefined) => (theme === 'primepet' ? PET : FOOD)
