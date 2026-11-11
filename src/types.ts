export type TipoLocal = 'cidade' | 'estado' | 'nacional';

export interface Concurso {
  id: number;
  concurso: string;
  vagas: number | null;
  cargos: string[];
  salario_max: number | null;
  escolaridade: string[];
  data_inscricao_inicio: string | null;
  data_inscricao_limite: string;
  organizadora: string | null;
  link: string;
}

export interface Local {
  id: string;
  tipo: TipoLocal;
  nome: string;
  uf: string | null;
  lat: number;
  lng: number;
  concursos: Concurso[];
}

export interface Dataset {
  meta: {
    schema_version: number;
    data_atual: string;
    fonte: string;
    fonte_url: string;
  };
  locais: Local[];
}
