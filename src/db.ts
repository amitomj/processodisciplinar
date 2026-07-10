import Dexie, {Table} from 'dexie';

export interface Arguido {
  id?: number;
  nome: string;
  nuit: string;
  tribunal: string;
  cargoArguido?: 'juiz' | 'oficial' | 'assistente';
}

export interface Morada {
  endereco: string;
  isNotification: boolean;
}

export interface Instrutor {
  id?: number;
  nome: string;
  nuit?: string;
  email?: string;
  telefone?: string;
  emails?: string[];
  moradas?: Morada[];
  telefones?: string[];
  cargo?: 'instrutor';
}

export interface Juiz {
  id?: number;
  nome: string;
  nuit?: string;
  email?: string;
  telefone?: string;
  emails?: string[];
  moradas?: Morada[];
  telefones?: string[];
  cargo?: 'juiz' | 'oficial' | 'assistente';
}

export interface AnexoMeta {
  id?: string;
  name: string;
  size: number;
  type: string;
  dataUrl: string; // Base64 encoding to persist files locally
  notes?: string;  // Optional custom notes for each attachment
}

export interface Processo {
  id?: number;
  numeroProcesso?: string;
  dataProcesso?: string; // Date of registration / initiation
  nomeArguido: string;
  nuitArguido: string;
  cargoArguido?: 'juiz' | 'oficial' | 'assistente';
  tribunal?: string;
  instrutorId?: number;
  instrutorNome?: string;
  step: number;
  innerSubStep?: number;
  tipoFacto: string;
  detalheFacto: string;
  decisao: 'sim' | 'nao' | 'instrucao' | null;
  arquivado: boolean;
  csmjFase: boolean;
  instrucaoFases: {
    i1: boolean;
    i2: boolean;
    i3: boolean;
  };
  iniciarInstrucao: boolean;
  inspecaoFases: {
    f1: boolean;
    f2: boolean;
    f2_1: boolean;
    f3: boolean;
    f4: boolean;
  };
  decisaoInspecao: 'sim' | 'nao' | null;
  csmjFases?: {
    c1: boolean;
    c2: boolean;
    c3: boolean;
  };
  decisaoCsmj?: 'sim' | 'nao' | null;
  participacaoFases?: {
    p1: boolean;
    p2: boolean;
    p3: boolean;
    p4: boolean;
    p5: boolean;
    p6: boolean;
  };
  decisaoParticipacao?: 'sim' | 'nao' | null;
  anexos: { [key: string]: AnexoMeta[] };
  status: 'draft' | 'saved';
  // Diligências de instrução
  diligenciasInstrutor?: boolean;
  diligenciasArguido?: boolean;
  diligenciasAceites?: boolean;
  diligenciasNaoAceites?: boolean;
  recursoArguidoChoice?: 'recorreu' | 'nao_recorreu' | null;
  recursoDecisaoInstrutor?: boolean;
  decisaoRecurso?: 'procedente' | 'improcedente' | null;
  diligenciasDeterminadasRecurso?: boolean;
  // Conclusão da Instrução
  conclusaoIndicios?: 'nao_existem' | 'existem' | null;
  relatorioFinal?: boolean;
  apresentacaoDL?: boolean;
  dlInconsistencias?: 'deteta' | 'nao_deteta' | null;
  dlRemessaPlenario?: boolean;
  dlDecideDevolucao?: boolean;
  dlDevolucaoInstrutor?: boolean;
  dlSanaInconsistencia?: boolean;
  mediocreFases?: {
    m1: boolean;
    m2: boolean;
    m3: boolean;
    m4: boolean;
    m5: boolean;
    m6: boolean;
    m7: boolean;
    m8: boolean;
    m9: boolean;
    m10: boolean;
    m11: boolean;
  };
  decisaoInquerito?: 'sim' | 'nao' | null;
  decisaoDisciplinar?: 'sim' | 'nao' | null;
  dlCycles?: Array<{
    id: string;
    inconsistencias: 'deteta' | 'nao_deteta' | null;
    remessaPlenario: boolean;
    decideDevolucao: boolean;
    devolucaoInstrutor: boolean;
    sanaInconsistencia: boolean;
  }>;
  faseSeguinteParecer?: boolean;
  faseSeguinteEnvioPres?: boolean;
  faseSeguinteConvocacao?: boolean;
  convocaoDecisao?: 'sancoes' | 'arquivamento' | null;
  comunicacaoArguido?: boolean;
  sancoesAplicadas?: string[];
  // Estados para "Existem indícios"
  acusaoElaboracao?: boolean;
  acusaoEnviada?: boolean;
  acusaoConstituirDefesa?: boolean;
  acusaoApresentacaoDefesa?: boolean;
  acusaoRelatorioFinal?: boolean;
  acusaoApresentacaoDL?: boolean;
  // Revisão das decisões disciplinares
  revisaoAtiva?: boolean;
  revisaoArquivada?: boolean;
  revisaoRequerida?: boolean;
  revisaoCsmjAprecia?: 'procedente' | 'improcedente' | null;
  revisaoNovoInstrutor?: boolean;
  revisaoInstrutorAprecia?: boolean;
  revisaoInstrutorInforma?: boolean;
  revisaoCsmjDelibera?: 'revogada' | 'alterada' | 'manutencao' | null;
  revisaoSancoesAplicadas?: string[];
  revisaoComunicacaoArguido?: boolean;
  updatedAt: number;
  deleted?: boolean;
  deletedAt?: number;
  deletedAnexos?: Array<{ key: string; anexo: AnexoMeta; deletedAt: number }>;
  datasAtos?: { [key: string]: string };
  notes?: ProcessoNota[];
  alarmCustomDate?: string;
  alarmEliminatedAt?: number;
}

export interface ProcessoNota {
  id: string;
  nodeKey?: string; // empty means general process note
  text: string;
  createdAt: number;
  author: string; // author email/name
  visibility: 'todos' | 'alguns' | 'apenas_eu';
  visibleToActors?: string[]; // array of actor names/NUITs who can see it
  reminderAt?: string; // 'YYYY-MM-DDTHH:mm'
  alarmDismissed?: boolean;
}

export class MyDatabase extends Dexie {
  arguidos!: Table<Arguido>;
  processos!: Table<Processo>;
  instrutores!: Table<Instrutor>;
  juizes!: Table<Juiz>;

  constructor() {
    super('ProcessoDisciplinarDBNewV2'); // using V2 database to ensure clean schema update
    this.version(1).stores({
      arguidos: '++id, nome, nuit',
      processos: '++id, nomeArguido, nuitArguido, status, updatedAt, instrutorId',
      instrutores: '++id, nome, nuit',
      juizes: '++id, nome, nuit'
    });
  }
}

export const db = new MyDatabase();
