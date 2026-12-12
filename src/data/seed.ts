import type { Time, Liga, Pais, Estado } from '../types/domain';

export const seedDatabase = async (): Promise<{
  times: Time[]; ligas: Liga[]; paises: Pais[]; estados: Estado[];
}> => {
  const res = await fetch(`${import.meta.env.BASE_URL}Default DB.json`);
  if (!res.ok) {
    throw new Error('Falha ao carregar o banco de dados padrão (' + res.status + ')');
  }
  return res.json();
};
