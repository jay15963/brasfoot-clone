import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Menu } from './pages/Menu';
import { SelecionarTime } from './pages/SelecionarTime';
import { IniciarCarreira } from './pages/IniciarCarreira';
import { ClubesInteressados } from './pages/ClubesInteressados';
import { Escritorio } from './pages/Escritorio';
import { Selecao } from './pages/Selecao';
import { Elenco } from './pages/Elenco';
import { Tabela } from './pages/Tabela';
import { Ranking } from './pages/Ranking';
import { Calendario } from './pages/Calendario';
import { EditorDB } from './pages/EditorDB';
import { Transferencias } from './pages/Transferencias';
import { PartidaAoVivo } from './pages/PartidaAoVivo';
import { FimTemporada } from './pages/FimTemporada';
import { CaixaEntrada } from './pages/CaixaEntrada';
import { Financas } from './pages/Financas';
import { Historico } from './pages/Historico';
import { Carreira } from './pages/Carreira';
import { Tutorial } from './pages/Tutorial';

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Menu />} />
          <Route path="selecionar-time" element={<SelecionarTime />} />
          <Route path="iniciar-carreira" element={<IniciarCarreira />} />
          <Route path="interessados" element={<ClubesInteressados />} />
          <Route path="escritorio" element={<Escritorio />} />
          <Route path="selecao" element={<Selecao />} />
          <Route path="elenco" element={<Elenco />} />
          <Route path="tabela" element={<Tabela />} />
          <Route path="ranking" element={<Ranking />} />
          <Route path="calendario" element={<Calendario />} />
          <Route path="inbox" element={<CaixaEntrada />} />
          <Route path="financas" element={<Financas />} />
          <Route path="carreira" element={<Carreira />} />
          <Route path="historico" element={<Historico />} />
          <Route path="tutorial" element={<Tutorial />} />
          <Route path="transferencias" element={<Transferencias />} />
          <Route path="editor" element={<EditorDB />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
        <Route path="partida" element={<PartidaAoVivo />} />
        <Route path="fim-temporada" element={<FimTemporada />} />
      </Routes>
    </BrowserRouter>
  );
}
