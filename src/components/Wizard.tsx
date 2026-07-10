import { useState, useEffect, useMemo } from 'react';
import { db, Arguido, Processo, AnexoMeta, Instrutor, Juiz } from '../db';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Save, 
  Trash2, 
  Paperclip, 
  ArrowLeft, 
  Check, 
  AlertCircle, 
  FolderClosed, 
  FileText, 
  ArrowRight,
  Sparkles,
  Info,
  CheckCircle2,
  Clock,
  Lock,
  Scale,
  Building,
  Hash,
  Plus,
  Users,
  AlertTriangle,
  Calendar,
  Search,
  X,
  Home
} from 'lucide-react';

interface ActorSelectProps {
  label: string;
  placeholder: string;
  options: Array<{ id?: number; nome: string; nuit?: string }>;
  valueId: number | undefined;
  onChange: (id: number | undefined, nome: string) => void;
  required?: boolean;
  emptyMessage: string;
}

const ActorAutocompleteSelect = ({
  placeholder,
  options,
  valueId,
  onChange,
}: ActorSelectProps) => {
  const sortedOptions = useMemo(() => {
    return [...options].sort((a, b) => a.nome.localeCompare(b.nome));
  }, [options]);

  const selectedOption = sortedOptions.find(o => o.id === valueId);
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Sync searchTerm with selected option if closed
  useEffect(() => {
    if (!isOpen) {
      setSearchTerm(selectedOption ? selectedOption.nome : '');
    }
  }, [selectedOption, isOpen]);

  const filtered = sortedOptions.filter(o => 
    o.nome.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (o.nuit || '').includes(searchTerm)
  );

  return (
    <div className="relative">
      <div className="flex items-center relative">
        <input
          type="text"
          placeholder={placeholder}
          value={searchTerm}
          onFocus={() => {
            setIsOpen(true);
            setSearchTerm(''); // clear to let them search easily
          }}
          onBlur={() => {
            // delay slightly to allow click on dropdown items to register
            setTimeout(() => setIsOpen(false), 200);
          }}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full p-4 pr-10 border-2 border-slate-200 rounded-xl focus:border-indigo-600 focus:outline-none transition font-semibold text-slate-800 bg-white"
        />
        <div className="absolute right-4 text-slate-400 pointer-events-none flex items-center gap-1">
          {selectedOption && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange(undefined, '');
                setSearchTerm('');
              }}
              className="p-1 hover:text-slate-600 rounded-full cursor-pointer pointer-events-auto"
            >
              <X size={14} />
            </button>
          )}
          <Search size={16} />
        </div>
      </div>

      {isOpen && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-60 overflow-y-auto divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="p-3 text-xs text-slate-400 font-semibold italic text-center">
              Nenhum registo encontrado
            </div>
          ) : (
            filtered.map((opt) => (
              <div
                key={opt.id}
                onMouseDown={() => {
                  onChange(opt.id, opt.nome);
                  setSearchTerm(opt.nome);
                  setIsOpen(false);
                }}
                className={`p-3 text-xs font-semibold hover:bg-slate-50 cursor-pointer flex items-center justify-between ${
                  valueId === opt.id ? 'bg-indigo-50 text-indigo-800' : 'text-slate-700'
                }`}
              >
                <span>{opt.nome}</span>
                {opt.nuit && <span className="text-[10px] text-slate-400 font-mono">NUIT: {opt.nuit}</span>}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

const ActorSelect = (props: ActorSelectProps) => {
  const { options, emptyMessage } = props;
  if (options.length === 0) {
    return (
      <div className="p-4 bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold rounded-xl">
        {emptyMessage}
      </div>
    );
  }

  if (options.length <= 25) {
    const sortedOptions = [...options].sort((a, b) => a.nome.localeCompare(b.nome));
    return (
      <select
        value={props.valueId || ''}
        onChange={(e) => {
          const val = e.target.value;
          if (val) {
            const selectedId = Number(val);
            const found = sortedOptions.find(o => o.id === selectedId);
            props.onChange(selectedId, found ? found.nome : '');
          } else {
            props.onChange(undefined, '');
          }
        }}
        className="w-full p-4 border-2 border-slate-200 rounded-xl focus:border-indigo-600 focus:outline-none transition font-semibold bg-white text-slate-800"
      >
        <option value="">{props.placeholder}</option>
        {sortedOptions.map((opt) => (
          <option key={opt.id} value={opt.id}>
            {opt.nome} {opt.nuit ? `(NUIT: ${opt.nuit})` : ''}
          </option>
        ))}
      </select>
    );
  }

  return <ActorAutocompleteSelect {...props} />;
};

export default function Wizard({ 
  onCancel, 
  resumeProcessId,
  initialStep,
  initialSubStep
}: { 
  onCancel: () => void; 
  resumeProcessId?: number; 
  initialStep?: number;
  initialSubStep?: number;
}) {
  const [activeProcessId, setActiveProcessId] = useState<number | undefined>(resumeProcessId);
  const [viewMode, setViewMode] = useState<'timeline' | 'wizard'>('timeline');
  const [floatingMinimized, setFloatingMinimized] = useState<boolean>(false);
  const [step, setStep] = useState(1);
  const [maxStep, setMaxStep] = useState<number>(1);
  const [numeroProcesso, setNumeroProcesso] = useState<string>('');
  const [dataProcesso, setDataProcesso] = useState<string>('');
  const [arguido, setArguido] = useState<Arguido>({ nome: '', nuit: '', tribunal: '' });
  const [facto, setFacto] = useState({ tipo: '', detalhe: '' });
  const isMediocreFlow = facto.tipo === 'Inspeção judicial' && (
    facto.detalhe === 'Classificação final de medíocre' ||
    (facto.detalhe && (facto.detalhe.includes('Medíocre') || facto.detalhe.includes('medíocre')))
  );
  const [existingUser, setExistingUser] = useState<Arguido | null>(null);

  const [instrutorId, setInstrutorId] = useState<number | undefined>(undefined);
  const [instrutorNome, setInstrutorNome] = useState<string>('');
  const [allInstrutores, setAllInstrutores] = useState<Instrutor[]>([]);
  const [allJuizes, setAllJuizes] = useState<Juiz[]>([]);
  const [quickAddMode, setQuickAddMode] = useState<boolean>(false);
  const [quickNome, setQuickNome] = useState<string>('');
  const [quickNuit, setQuickNuit] = useState<string>('');

  // Quick-creation states for defendants and instructors
  const [showQuickAddArguido, setShowQuickAddArguido] = useState(false);
  const [newArguidoNome, setNewArguidoNome] = useState('');
  const [newArguidoNuit, setNewArguidoNuit] = useState('');
  const [newArguidoTribunal, setNewArguidoTribunal] = useState('');

  const [showQuickAddInstrutor, setShowQuickAddInstrutor] = useState(false);
  const [newInstrutorNome, setNewInstrutorNome] = useState('');
  const [newInstrutorNuit, setNewInstrutorNuit] = useState('');
  const [newInstrutorEmail, setNewInstrutorEmail] = useState('');
  const [newInstrutorTelefone, setNewInstrutorTelefone] = useState('');

  const [decisao, setDecisao] = useState<'sim' | 'nao' | 'instrucao' | null>(null);
  const [arquivado, setArquivado] = useState(false);
  const [csmjFase, setCsmjFase] = useState(false);
  
  const [instrucaoFases, setInstrucaoFases] = useState({
    i1: false,
    i2: false,
    i3: false,
  });
  const [iniciarInstrucao, setIniciarInstrucao] = useState(false);

  // Diligências de instrução
  const [diligenciasInstrutor, setDiligenciasInstrutor] = useState(false);
  const [diligenciasArguido, setDiligenciasArguido] = useState(false);
  const [diligenciasAceites, setDiligenciasAceites] = useState(false);
  const [diligenciasNaoAceites, setDiligenciasNaoAceites] = useState(false);
  const [recursoArguidoChoice, setRecursoArguidoChoice] = useState<'recorreu' | 'nao_recorreu' | null>(null);
  const [recursoDecisaoInstrutor, setRecursoDecisaoInstrutor] = useState(false);
  const [decisaoRecurso, setDecisaoRecurso] = useState<'procedente' | 'improcedente' | null>(null);
  const [diligenciasDeterminadasRecurso, setDiligenciasDeterminadasRecurso] = useState(false);

  // Conclusão da Instrução
  const [conclusaoIndicios, setConclusaoIndicios] = useState<'nao_existem' | 'existem' | null>(null);
  const [relatorioFinal, setRelatorioFinal] = useState(false);
  const [apresentacaoDL, setApresentacaoDL] = useState(false);
  const [dlInconsistencias, setDlInconsistencias] = useState<'deteta' | 'nao_deteta' | null>(null);
  const [dlRemessaPlenario, setDlRemessaPlenario] = useState(false);
  const [dlDecideDevolucao, setDlDecideDevolucao] = useState(false);
  const [dlDevolucaoInstrutor, setDlDevolucaoInstrutor] = useState(false);
  const [dlSanaInconsistencia, setDlSanaInconsistencia] = useState(false);
  const [dlCycles, setDlCycles] = useState<Array<{
    id: string;
    inconsistencias: 'deteta' | 'nao_deteta' | null;
    remessaPlenario: boolean;
    decideDevolucao: boolean;
    devolucaoInstrutor: boolean;
    sanaInconsistencia: boolean;
  }>>([
    {
      id: 'cycle_1',
      inconsistencias: null,
      remessaPlenario: false,
      decideDevolucao: false,
      devolucaoInstrutor: false,
      sanaInconsistencia: false,
    }
  ]);
   const [faseSeguinteParecer, setFaseSeguinteParecer] = useState(false);
  const [faseSeguinteEnvioPres, setFaseSeguinteEnvioPres] = useState(false);
  const [faseSeguinteConvocacao, setFaseSeguinteConvocacao] = useState(false);
  const [convocaoDecisao, setConvocaoDecisao] = useState<'sancoes' | 'arquivamento' | null>(null);
  const [comunicacaoArguido, setComunicacaoArguido] = useState(false);
  const [sancoesAplicadas, setSancoesAplicadas] = useState<string[]>([]);

  // Estados para "Existem indícios"
  const [acusaoElaboracao, setAcusaoElaboracao] = useState(false);
  const [acusaoEnviada, setAcusaoEnviada] = useState(false);
  const [acusaoConstituirDefesa, setAcusaoConstituirDefesa] = useState(false);
  const [acusaoApresentacaoDefesa, setAcusaoApresentacaoDefesa] = useState(false);
  const [acusaoRelatorioFinal, setAcusaoRelatorioFinal] = useState(false);
  const [acusaoApresentacaoDL, setAcusaoApresentacaoDL] = useState(false);

  const [inspecaoFases, setInspecaoFases] = useState({
    f1: false,
    f2: false,
    f2_1: false,
    f3: false,
    f4: false,
  });
  const [decisaoInspecao, setDecisaoInspecao] = useState<'sim' | 'nao' | null>(null);

  const [csmjFases, setCsmjFases] = useState({
    c1: false,
    c2: false,
    c3: false,
  });
  const [decisaoCsmj, setDecisaoCsmj] = useState<'sim' | 'nao' | null>(null);

  const [participacaoFases, setParticipacaoFases] = useState({
    p1: false,
    p2: false,
    p3: false,
    p4: false,
    p5: false,
    p6: false,
  });
  const [decisaoParticipacao, setDecisaoParticipacao] = useState<'sim' | 'nao' | null>(null);

  const [mediocreFases, setMediocreFases] = useState({
    m1: false,
    m2: false,
    m3: false,
    m4: false,
    m5: false,
    m6: false,
    m7: false,
    m8: false,
    m9: false,
    m10: false,
    m11: false,
  });
  const [decisaoInquerito, setDecisaoInquerito] = useState<'sim' | 'nao' | null>(null);
  const [decisaoDisciplinar, setDecisaoDisciplinar] = useState<'sim' | 'nao' | null>(null);

  const [datasAtos, setDatasAtos] = useState<{ [key: string]: string }>({});

  const getTodayString = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const handleCheckboxToggle = (key: string, currentChecked: boolean, setter: (nextVal: boolean) => void) => {
    const nextChecked = !currentChecked;
    setter(nextChecked);
    if (nextChecked) {
      if (!datasAtos[key]) {
        setDatasAtos(prev => ({ ...prev, [key]: getTodayString() }));
      }
    } else {
      setDatasAtos(prev => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    }
  };

  const setDecisionWithDate = (key: string, value: any, setter: (val: any) => void) => {
    setter(value);
    if (value !== null && value !== undefined) {
      if (!datasAtos[key]) {
        setDatasAtos(prev => ({ ...prev, [key]: getTodayString() }));
      }
    } else {
      setDatasAtos(prev => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    }
  };

  const renderDateField = (key: string) => {
    return (
      <div className="mt-2 p-2 bg-indigo-50/50 border border-indigo-100 rounded-lg flex items-center gap-3">
        <label className="text-[10px] font-extrabold text-indigo-700 uppercase tracking-wider flex items-center gap-1 shrink-0 select-none">
          <Calendar size={12} className="text-indigo-500" />
          <span>Data do ato / decisão:</span>
        </label>
        <input 
          type="date"
          value={datasAtos[key] || ''}
          onChange={(e) => {
            const val = e.target.value;
            setDatasAtos(prev => ({ ...prev, [key]: val }));
          }}
          className="flex-1 text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 rounded px-2 py-1 focus:outline-none focus:border-indigo-600 font-mono shadow-2xs"
        />
      </div>
    );
  };

  const renderDateAndFileList = (key: string, isChecked: boolean = true, showUploadButton: boolean = true) => {
    if (!isChecked) return null;
    return (
      <div className="space-y-2 mt-2">
        {showUploadButton && (
          <div className="flex items-center gap-2">
            <label className="text-[10px] font-bold text-indigo-600 bg-white border border-indigo-200 px-2.5 py-1 rounded-lg hover:bg-slate-50 cursor-pointer flex items-center gap-1 transition">
              <Paperclip size={10} />
              <span>Anexar Documento / Ofício</span>
              <input 
                type="file" 
                multiple 
                onChange={(e) => handleFileAttach(key, e.target.files)} 
                className="hidden" 
              />
            </label>
            <span className="text-[10px] text-slate-400">({anexos[key]?.length || 0} ficheiros)</span>
          </div>
        )}
        {renderDateField(key)}
        {renderFileList(key)}
      </div>
    );
  };

  const renderSharedConcludingFlow = () => {
    return (
      <div className="space-y-4 pt-2">
        {/* 5. Departamento Legal elabora parecer que é remetido à Secretaria-Geral */}
        <div className="space-y-2 p-3 bg-white border border-slate-150 rounded-xl shadow-2xs">
          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input 
              type="checkbox" 
              checked={faseSeguinteParecer} 
              onChange={() => handleCheckboxToggle('fase_parecer', faseSeguinteParecer, setFaseSeguinteParecer)}
              className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-600 shrink-0 mt-0.5 cursor-pointer"
            />
            <div>
              <span className="text-xs font-bold text-slate-800 block">Departamento Legal elabora parecer que é remetido à Secretaria-Geral</span>
              <span className="text-[10px] text-slate-450 block mt-0.5">Parecer fundamentado do departamento jurídico.</span>
            </div>
          </label>
          {renderDateAndFileList('fase_parecer', faseSeguinteParecer)}
        </div>

        {/* 6. Secretaria-Geral envia ao Presidente do CSMJ */}
        <div className="space-y-2 p-3 bg-white border border-slate-150 rounded-xl shadow-2xs">
          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input 
              type="checkbox" 
              checked={faseSeguinteEnvioPres} 
              onChange={() => handleCheckboxToggle('fase_envio_pres', faseSeguinteEnvioPres, setFaseSeguinteEnvioPres)}
              className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-600 shrink-0 mt-0.5 cursor-pointer"
            />
            <div>
              <span className="text-xs font-bold text-slate-800 block">Secretaria-Geral envia ao Presidente do CSMJ</span>
              <span className="text-[10px] text-slate-450 block mt-0.5">Envio do expediente para o Presidente do Conselho Superior.</span>
            </div>
          </label>
          {renderDateAndFileList('fase_envio_pres', faseSeguinteEnvioPres)}
        </div>

        {/* 7. Convocação do Plenário/Comissão Permanente para decisão – 12 meses */}
        <div className="space-y-2 p-3 bg-white border border-slate-150 rounded-xl shadow-2xs">
          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input 
              type="checkbox" 
              checked={faseSeguinteConvocacao} 
              onChange={() => handleCheckboxToggle('fase_convocacao', faseSeguinteConvocacao, setFaseSeguinteConvocacao)}
              className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-600 shrink-0 mt-0.5 cursor-pointer"
            />
            <div>
              <span className="text-xs font-bold text-slate-800 block">Convocação do Plenário/Comissão Permanente para decisão – 12 meses</span>
              <span className="text-[10px] text-slate-450 block mt-0.5">Convocação oficial do órgão plenário para apreciação do relatório final.</span>
            </div>
          </label>
          {renderDateAndFileList('fase_convocacao', faseSeguinteConvocacao)}

          {faseSeguinteConvocacao && (
            <div className="p-3 bg-indigo-50/50 border border-indigo-200 rounded-xl space-y-3 mt-2">
              <p className="text-[10px] font-black text-indigo-805 uppercase tracking-wider">Resultado da Convocação (Escolha uma opção):</p>
              <div className="flex gap-6">
                <label className="flex items-center gap-1.5 text-xs font-bold text-slate-850 cursor-pointer select-none">
                  <input 
                    type="radio" 
                    name="convocaoDecisaoNaoExistemRadio" 
                    value="sancoes" 
                    checked={convocaoDecisao === 'sancoes'}
                    onChange={() => setConvocaoDecisao('sancoes')}
                    className="w-4.5 h-4.5 accent-indigo-600 cursor-pointer"
                  />
                  <span>Aplicação de sanções</span>
                </label>

                <label className="flex items-center gap-1.5 text-xs font-bold text-slate-850 cursor-pointer select-none">
                  <input 
                    type="radio" 
                    name="convocaoDecisaoNaoExistemRadio" 
                    value="arquivamento" 
                    checked={convocaoDecisao === 'arquivamento'}
                    onChange={() => setConvocaoDecisao('arquivamento')}
                    className="w-4.5 h-4.5 accent-indigo-600 cursor-pointer"
                  />
                  <span>Arquivamento</span>
                </label>
              </div>

              {convocaoDecisao === 'sancoes' && (
                <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-2.5 shadow-3xs max-w-md mt-2">
                  <p className="text-[10px] font-extrabold uppercase text-indigo-750 tracking-wider">Selecione as Sanções Aplicadas (com checkbox):</p>
                  <div className="grid grid-cols-1 gap-2 border-t border-slate-100 pt-2">
                    {[
                      { id: 'advertencia', label: 'Advertência' },
                      { id: 'repreensao_registada', label: 'Repreensão Registada' },
                      { id: 'multa', label: 'Multa' },
                      { id: 'despromocao', label: 'Despromoção' },
                      { id: 'transferencia_compulsiva', label: 'Transferência Compulsiva' },
                      { id: 'inactividade', label: 'Inactividade' },
                      { id: 'aposentacao_compulsiva', label: 'Aposentação Compulsiva' },
                      { id: 'demissao', label: 'Demissão' },
                      { id: 'expulsao', label: 'Expulsão' },
                    ].map((sancao) => {
                      const isChecked = sancoesAplicadas.includes(sancao.id);
                      return (
                        <label key={sancao.id} className="flex items-center gap-2 cursor-pointer select-none py-0.5 hover:bg-slate-50 rounded px-1 transition">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {
                              if (isChecked) {
                                setSancoesAplicadas(sancoesAplicadas.filter(x => x !== sancao.id));
                              } else {
                                setSancoesAplicadas([...sancoesAplicadas, sancao.id]);
                              }
                            }}
                            className="w-4 h-4 accent-indigo-600 rounded cursor-pointer"
                          />
                          <span className="text-xs text-slate-700 font-semibold">{sancao.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 8. Comunicação ao arguido */}
        <div className="space-y-2 p-3 bg-white border border-slate-150 rounded-xl shadow-2xs">
          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input 
              type="checkbox" 
              checked={comunicacaoArguido} 
              onChange={() => handleCheckboxToggle('fase_comunicacao_arguido_doc', comunicacaoArguido, setComunicacaoArguido)}
              className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-600 shrink-0 mt-0.5 cursor-pointer"
            />
            <div>
              <span className="text-xs font-bold text-slate-800 block">Comunicação ao arguido</span>
              <span className="text-[10px] text-slate-450 block mt-0.5">Notificação formal da deliberação plenária ao arguido.</span>
            </div>
          </label>
          {renderDateAndFileList('fase_comunicacao_arguido_doc', comunicacaoArguido)}
        </div>
      </div>
    );
  };

  const [deletedAnexos, setDeletedAnexos] = useState<Array<{ key: string; anexo: AnexoMeta; deletedAt: number }>>([]);
  const [anexos, setAnexos] = useState<{ [key: string]: AnexoMeta[] }>({
    step1: [],
    step2: [],
    f1: [],
    f2: [],
    f3: [],
    m1: [],
    m2: [],
    m3: [],
    m4: [],
    m5: [],
    m6: [],
    m7: [],
    m8: [],
    m9: [],
    m10: [],
    m11: [],
    i1: [],
    i2: [],
    i3: [],
    dil_instrutor: [],
    dil_arguido: [],
    dil_aceites: [],
    dil_nao_aceites: [],
    recurso_decisao: [],
    decisao_recurso: [],
    conclusao_relatorio: [],
    conclusao_apresentacao_dl: [],
    dl_remessa_plenario: [],
    dl_decide_devolucao: [],
    dl_devolucao_instrutor: [],
    dl_sana_inconsistencia: [],
    fase_parecer: [],
    fase_envio_pres: [],
    fase_convocacao: [],
    convocao_decisao: [],
  });

  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [innerSubStep, setInnerSubStep] = useState<number>(1); // inner sub-step in wizard screen 3

  const [localToast, setLocalToast] = useState<{ message: string; type: 'success' | 'info' } | null>(null);

  const applyTemplate = (type: 'abandon' | 'mediocre' | 'irregularidades') => {
    if (type === 'abandon') {
      setNumeroProcesso('P-CSMJ-2026/088');
      setArguido({
        nome: 'Dra. Leonor Teresa Chichava Chigogoro',
        nuit: '100877234',
        tribunal: 'Tribunal Judicial de Sofala - Secção Cível'
      });
      setFacto({
        tipo: 'Participação espontânea',
        detalhe: 'Ausência ao serviço judicial injustificada por mais de 30 dias consecutivos sem aviso prévio.'
      });
      setDecisao('instrucao');
      setIniciarInstrucao(true);
      setDiligenciasInstrutor(true);
    } else if (type === 'mediocre') {
      setNumeroProcesso('P-CSMJ-2026/091');
      setArguido({
        nome: 'Dr. Jofre Zacarias Tembe',
        nuit: '100455821',
        tribunal: 'Tribunal de Trabalho de Inhambane'
      });
      setFacto({
        tipo: 'Inspeção judicial',
        detalhe: 'Obtenção de classificação de "Medíocre" pelo inspetor judicial relator na última avaliação ordinária.'
      });
      setDecisao(null);
      setIniciarInstrucao(false);
    } else if (type === 'irregularidades') {
      setNumeroProcesso('P-CSMJ-2026/095');
      setArguido({
        nome: 'Dra. Amélia de Lurdes Mavila de Castro',
        nuit: '100492831',
        tribunal: 'Secção de Execução de Penas da Beira'
      });
      setFacto({
        tipo: 'Conhecimento direto do CSMJ',
        detalhe: 'Denúncia fundamentada quanto à suposta emissão irregular e expedida de alvarás de soltura no âmbito judiciário.'
      });
      setDecisao('instrucao');
      setIniciarInstrucao(true);
    }

    setStep(1);

    if (allInstrutores.length > 0) {
      setInstrutorId(allInstrutores[0].id);
      setInstrutorNome(allInstrutores[0].nome);
    } else {
      setInstrutorId(undefined);
      setInstrutorNome('');
    }

    setLocalToast({
      message: `Modelo de Caso "${type === 'abandon' ? 'Abandono de Cargo' : type === 'mediocre' ? 'Classificação de Medíocre' : 'Ordens de Soltura Irregulares'}" carregado com sucesso! Siga o caminho legal ou use o simulador de trâmites abaixo.`,
      type: 'success'
    });
    setTimeout(() => setLocalToast(null), 5000);
  };

  const fastForwardToPhase = (phase: number) => {
    if (!numeroProcesso.trim() || !arguido.nome.trim()) {
      setNumeroProcesso('P-CSMJ-2026/102');
      setArguido({
        nome: 'Dr. Salvador Francisco Manhiça',
        nuit: '100115599',
        tribunal: 'Tribunal Judicial do Distrito da Manhiça'
      });
      setFacto({
        tipo: 'Participação espontânea',
        detalhe: 'Reporte interno de desvio ético-deontológico no exercício das funções de magistratura.'
      });
    }

    if (!instrutorId && allInstrutores.length > 0) {
      setInstrutorId(allInstrutores[0].id);
      setInstrutorNome(allInstrutores[0].nome);
    }

    if (phase === 1) {
      setDecisao(null);
      setIniciarInstrucao(false);
      setArquivado(false);
      setCsmjFase(false);
      setInstrucaoFases({ i1: false, i2: false, i3: false });
      setDiligenciasInstrutor(false);
      setDiligenciasArguido(false);
      setDiligenciasAceites(false);
      setDiligenciasNaoAceites(false);
      setRecursoArguidoChoice(null);
      setConclusaoIndicios(null);
      setRelatorioFinal(false);
      setApresentacaoDL(false);
      setFaseSeguinteParecer(false);
      setFaseSeguinteConvocacao(false);
      setConvocaoDecisao(null);
    } 
    else if (phase === 2) {
      setDecisao('instrucao');
      setIniciarInstrucao(true);
      setArquivado(false);
      setCsmjFase(true);
      setInstrucaoFases({ i1: true, i2: true, i3: false });
      setDiligenciasInstrutor(false);
      setDiligenciasArguido(false);
      setDiligenciasAceites(false);
      setDiligenciasNaoAceites(false);
      setRecursoArguidoChoice(null);
      setConclusaoIndicios(null);
      setRelatorioFinal(false);
    }
    else if (phase === 3) {
      setDecisao('instrucao');
      setIniciarInstrucao(true);
      setArquivado(false);
      setCsmjFase(true);
      setInstrucaoFases({ i1: true, i2: true, i3: true });
      setDiligenciasInstrutor(true);
      setDiligenciasArguido(true);
      setDiligenciasAceites(true);
      setDiligenciasNaoAceites(false);
      setRecursoArguidoChoice('nao_recorreu');
      setConclusaoIndicios(null);
      setRelatorioFinal(false);
    }
    else if (phase === 4) {
      setDecisao('instrucao');
      setIniciarInstrucao(true);
      setArquivado(false);
      setCsmjFase(true);
      setInstrucaoFases({ i1: true, i2: true, i3: true });
      setDiligenciasInstrutor(true);
      setDiligenciasArguido(true);
      setDiligenciasAceites(true);
      setDiligenciasNaoAceites(false);
      setRecursoArguidoChoice('nao_recorreu');
      setConclusaoIndicios('existem');
      setRelatorioFinal(true);
      setApresentacaoDL(true);
    }
    else if (phase === 5) {
      setDecisao('instrucao');
      setIniciarInstrucao(true);
      setArquivado(false);
      setCsmjFase(true);
      setInstrucaoFases({ i1: true, i2: true, i3: true });
      setDiligenciasInstrutor(true);
      setDiligenciasArguido(true);
      setDiligenciasAceites(true);
      setDiligenciasNaoAceites(false);
      setRecursoArguidoChoice('nao_recorreu');
      setConclusaoIndicios('existem');
      setRelatorioFinal(true);
      setApresentacaoDL(true);
      setFaseSeguinteParecer(true);
      setFaseSeguinteEnvioPres(true);
      setFaseSeguinteConvocacao(true);
      setConvocaoDecisao('sancoes');
    }

    setLocalToast({
      message: `Estado do processo avançado com sucesso para a fase ${phase}! Visualize as alterações nas caixas interativas abaixo.`,
      type: 'success'
    });
    setTimeout(() => setLocalToast(null), 5000);
  };

  // Load instructors & judges lists from local database on assembly
  useEffect(() => {
    async function fetchActors() {
      try {
        const list = await db.instrutores.toArray();
        setAllInstrutores(list);
        const jList = await db.juizes.toArray();
        setAllJuizes(jList);
      } catch (err) {
        console.error('Erro ao listar atores no assistente:', err);
      }
    }
    fetchActors();
  }, []);

  // Load process state if we are resuming
  useEffect(() => {
    async function loadProcess() {
      if (!resumeProcessId) return;
      try {
        const proc = await db.processos.get(resumeProcessId);
        if (proc) {
          const actualStep = proc.step || 1;
          setMaxStep(actualStep);
          setStep(initialStep !== undefined ? initialStep : actualStep);
          setNumeroProcesso(proc.numeroProcesso || '');
          setDataProcesso(proc.dataProcesso || '');
          setArguido({
            nome: proc.nomeArguido,
            nuit: proc.nuitArguido,
            tribunal: proc.tribunal || '',
            cargoArguido: proc.cargoArguido,
          });
          setInstrutorId(proc.instrutorId);
          setInstrutorNome(proc.instrutorNome || '');
          setFacto({
            tipo: proc.tipoFacto,
            detalhe: proc.detalheFacto,
          });
          setDecisao(proc.decisao);
          setArquivado(proc.arquivado);
          setCsmjFase(proc.csmjFase);
          setInstrucaoFases(proc.instrucaoFases || { i1: false, i2: false, i3: false });
          setIniciarInstrucao(proc.iniciarInstrucao);
          
          setDiligenciasInstrutor(proc.diligenciasInstrutor || false);
          setDiligenciasArguido(proc.diligenciasArguido || false);
          setDiligenciasAceites(proc.diligenciasAceites || false);
          setDiligenciasNaoAceites(proc.diligenciasNaoAceites || false);
          setRecursoArguidoChoice(proc.recursoArguidoChoice || null);
          setRecursoDecisaoInstrutor(proc.recursoDecisaoInstrutor || false);
          setDecisaoRecurso(proc.decisaoRecurso || null);
          setDiligenciasDeterminadasRecurso(proc.diligenciasDeterminadasRecurso || false);

          // Load Conclusão da Instrução states
          setConclusaoIndicios(proc.conclusaoIndicios || null);
          setRelatorioFinal(proc.relatorioFinal || false);
          setApresentacaoDL(proc.apresentacaoDL || false);
          setDlInconsistencias(proc.dlInconsistencias || null);
          setDlRemessaPlenario(proc.dlRemessaPlenario || false);
          setDlDecideDevolucao(proc.dlDecideDevolucao || false);
          setDlDevolucaoInstrutor(proc.dlDevolucaoInstrutor || false);
          setDlSanaInconsistencia(proc.dlSanaInconsistencia || false);
          const loadedCycles = proc.dlCycles || [
            {
              id: 'cycle_1',
              inconsistencias: proc.dlInconsistencias || null,
              remessaPlenario: proc.dlRemessaPlenario || false,
              decideDevolucao: proc.dlDecideDevolucao || false,
              devolucaoInstrutor: proc.dlDevolucaoInstrutor || false,
              sanaInconsistencia: proc.dlSanaInconsistencia || false,
            }
          ];
          setDlCycles(loadedCycles);
           setFaseSeguinteParecer(proc.faseSeguinteParecer || false);
          setFaseSeguinteEnvioPres(proc.faseSeguinteEnvioPres || false);
          setFaseSeguinteConvocacao(proc.faseSeguinteConvocacao || false);
          setConvocaoDecisao(proc.convocaoDecisao || null);
          setComunicacaoArguido(proc.comunicacaoArguido || false);
          setSancoesAplicadas(proc.sancoesAplicadas || []);

          // Carregar estados do Existem indícios
          setAcusaoElaboracao(proc.acusaoElaboracao || false);
          setAcusaoEnviada(proc.acusaoEnviada || false);
          setAcusaoConstituirDefesa(proc.acusaoConstituirDefesa || false);
          setAcusaoApresentacaoDefesa(proc.acusaoApresentacaoDefesa || false);
          setAcusaoRelatorioFinal(proc.acusaoRelatorioFinal || false);
          setAcusaoApresentacaoDL(proc.acusaoApresentacaoDL || false);

          setInspecaoFases(proc.inspecaoFases || { f1: false, f2: false, f2_1: false, f3: false, f4: false });
          setDecisaoInspecao(proc.decisaoInspecao);
          setCsmjFases(proc.csmjFases || { c1: false, c2: false, c3: false });
          setDecisaoCsmj(proc.decisaoCsmj || null);
          setParticipacaoFases(proc.participacaoFases || { p1: false, p2: false, p3: false, p4: false, p5: false, p6: false });
          setDecisaoParticipacao(proc.decisaoParticipacao || null);
          setMediocreFases(proc.mediocreFases || {
            m1: false, m2: false, m3: false, m4: false, m5: false, m6: false, m7: false, m8: false, m9: false, m10: false, m11: false
          });
          setDecisaoInquerito(proc.decisaoInquerito || null);
          setDecisaoDisciplinar(proc.decisaoDisciplinar || null);
          setAnexos(proc.anexos || {});
          setDeletedAnexos(proc.deletedAnexos || []);
          setDatasAtos(proc.datasAtos || {});
          
           // Determine where in Step 3 we left off for better UX
           if (initialSubStep !== undefined) {
             setInnerSubStep(initialSubStep > 4 ? 4 : initialSubStep);
           } else if (proc.innerSubStep !== undefined) {
             setInnerSubStep(proc.innerSubStep > 4 ? 4 : proc.innerSubStep);
           } else {
             const targetStep = initialStep !== undefined ? initialStep : proc.step;
             if (targetStep === 3) {
               // Check if inspection and chosen 'sim'
               if (proc.tipoFacto === 'Inspeção judicial' && proc.detalheFacto === 'Inspetor judicial deteta ou lhe é comunicado') {
                 if (proc.decisaoInspecao === 'sim') {
                   setInnerSubStep(2); // Instruction checkboxes
                 } else {
                   setInnerSubStep(1); // Main communication checkboxes
                 }
               } else {
                 if (proc.decisao === 'sim' || proc.decisao === 'instrucao') {
                   setInnerSubStep(2); // Instruction checkboxes
                 } else {
                   setInnerSubStep(1); // Decisao Sim/Nao
                 }
               }
             }
           }

           // Auto-scroll to the designated section after component mounts and data is loaded
            let targetSubStep = initialSubStep;
            let attempts = 0;
            const scrollInterval = setInterval(() => {
              // If targetSubStep is undefined, try to dynamically detect it from the updated state
              let currentTarget = targetSubStep;
              if (currentTarget === undefined) {
                const nodes = getTimelineNodes(proc);
                const firstActive = nodes.find(n => !n.completed && !n.locked);
                if (firstActive) {
                  if (firstActive.key === 'identificacao') currentTarget = 0;
                  else if (firstActive.key === 'conhecimento') currentTarget = 0;
                  else if (firstActive.key === 'decisao') currentTarget = 1;
                  else if (firstActive.key === 'instrucao-pre') currentTarget = 2;
                  else if (firstActive.key === 'diligencias') currentTarget = 3;
                  else if (firstActive.key === 'conclusao') currentTarget = 4;
                  else if (firstActive.key === 'inconsistencias-dl') currentTarget = 4.5;
                  else if (firstActive.key === 'plenario-final') currentTarget = 5;
                }
              }

              if (currentTarget !== undefined) {
                let el = null;
                if (currentTarget === 0) {
                  el = document.getElementById('sec-identificacao') || document.getElementById('sec-conhecimento');
                } else if (currentTarget === 1) {
                  setInnerSubStep(1);
                  el = document.getElementById('sec-decisao');
                } else if (currentTarget === 2) {
                  setInnerSubStep(2);
                  el = document.getElementById('sec-instrucao-pre');
                } else if (currentTarget === 3) {
                  setInnerSubStep(3);
                  el = document.getElementById('sec-diligencias');
                } else if (currentTarget === 4) {
                  setInnerSubStep(4);
                  el = document.getElementById('sec-conclusao');
                } else if (currentTarget === 4.5) {
                  setInnerSubStep(4);
                  el = document.getElementById('sec-inconsistencias-dl');
                } else if (currentTarget === 5) {
                  setInnerSubStep(4);
                  el = document.getElementById('sec-comunicacao-arguido') || document.getElementById('sec-plenario-final');
                }

                if (el) {
                  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  clearInterval(scrollInterval);
                }
              }

              attempts++;
              if (attempts > 30) {
                clearInterval(scrollInterval);
              }
            }, 100);
            /* Old setTimeout bypassed */
            const oldTimeoutBypassed = () => {
             if (initialSubStep !== undefined) {
               let targetId = '';
               if (initialSubStep === 1) targetId = 'decisao';
               else if (initialSubStep === 2) targetId = 'instrucao-pre';
               else if (initialSubStep === 3) targetId = 'diligencias';
               else if (initialSubStep === 4) targetId = 'conclusao';
               else if (initialSubStep === 5) targetId = 'plenario-final';

               if (targetId) {
                 const el = document.getElementById(`sec-${targetId}`);
                 if (el) {
                   el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                 }
               }
             }
            };
        }
      } catch (err) {
        console.error('Falha ao carregar processo pendente:', err);
      }
    }
    loadProcess();
  }, [resumeProcessId, initialStep, initialSubStep]);

  const lookupArguido = async (query: string, field: 'nome' | 'nuit') => {
    if (!query) {
      setExistingUser(null);
      return;
    }
    try {
      const result = await db.arguidos.where(field).equals(query).first();
      if (result) setExistingUser(result);
    } catch (e) {
      console.warn('Erro ao pesquisar arguido:', e);
    }
  };

  const useExisting = () => {
    if (existingUser) {
      setArguido({
        nome: existingUser.nome,
        nuit: existingUser.nuit,
        tribunal: existingUser.tribunal || '',
        cargoArguido: existingUser.cargoArguido,
      });
    }
    setExistingUser(null);
  };

  // Convert uploaded files to base64 and append
  const handleFileAttach = (key: string, files: FileList | null) => {
    if (!files || files.length === 0) return;
    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const meta: AnexoMeta = {
          id: Math.random().toString(36).substr(2, 9),
          name: file.name,
          size: file.size,
          type: file.type,
          dataUrl: reader.result as string,
        };
        setAnexos((prev) => ({
          ...prev,
          [key]: [...(prev[key] || []), meta],
        }));
      };
      reader.readAsDataURL(file);
    });
  };

  const handleRemoveFile = (key: string, fileId: string) => {
    setAnexos((prev) => {
      const targetList = prev[key] || [];
      const fileToSoftDelete = targetList.find(f => f.id === fileId);
      if (fileToSoftDelete) {
        setDeletedAnexos((prevDel) => [
          ...prevDel,
          {
            key,
            anexo: fileToSoftDelete,
            deletedAt: Date.now()
          }
        ]);
      }
      return {
        ...prev,
        [key]: targetList.filter((f) => f.id !== fileId)
      };
    });
  };

  const handleUpdateFileNotes = (key: string, fileId: string, notes: string) => {
    setAnexos((prev) => {
      const list = prev[key] || [];
      const updatedList = list.map(f => f.id === fileId ? { ...f, notes } : f);
      return {
        ...prev,
        [key]: updatedList
      };
    });
  };

  const renderFileList = (key: string) => {
    const list = anexos[key] || [];
    if (list.length === 0) return null;
    return (
      <div className="mt-3 space-y-1.5">
        {list.map((file) => (
          <div key={file.id} className="flex flex-col gap-1.5 p-2 bg-slate-50 rounded-lg border border-slate-150 text-xs text-slate-700">
            <div className="flex items-center justify-between">
              <span className="font-semibold truncate max-w-[200px]">{file.name}</span>
              <button 
                type="button"
                onClick={() => handleRemoveFile(key, file.id!)} 
                className="text-red-500 hover:text-red-700 p-1 cursor-pointer"
              >
                <Trash2 size={14} />
              </button>
            </div>
            <input 
              type="text"
              placeholder="Observações / Notas (opcional)"
              value={file.notes || ''}
              onChange={(e) => handleUpdateFileNotes(key, file.id!, e.target.value)}
              className="w-full text-[11px] px-2 py-1 border border-slate-200 rounded-md bg-white text-slate-800 placeholder-slate-400 focus:outline-hidden focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400"
            />
          </div>
        ))}
      </div>
    );
  };

  const renderMediocreFlow = () => {
    // Checkboxes definition
    const step1Checkboxes = [
      { label: 'Relatório remetido ao Diretor dos Serviços Centrais de Acção Inspectiva', key: 'm1' },
      { label: 'Envia ao Inspector-Geral', key: 'm2' },
      { label: 'Remessa para o CSMJ', key: 'm3' },
      { label: 'Presidente convoca Plenário/Comissão Permanente para decidir a instauração de um inquérito', key: 'm4' },
    ];

    const step2Checkboxes = [
      { label: 'Condução do inquérito', key: 'm5' },
      { label: 'Presidente do CSMJ toma conhecimento', key: 'm6' },
      { label: 'Presidente convoca Plenário/Comissão Permanente para decidir a instauração de um processo disciplinar', key: 'm7' },
    ];

    const step3Checkboxes = [
      { label: 'Instauração de um processo disciplinar', key: 'm8' },
      { label: 'Remetido para Departamento Legal para autuação', key: 'm9' },
      { label: 'Enviado para instrutor', key: 'm10' },
      { label: 'Instrutor comunica ao CSMJ e ao arguido que recebeu o processo - Inicio da instrução', key: 'm11' },
    ];

    return (
      <div className="space-y-6">
        {/* FASE A: Inquérito Inicial */}
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <span className="w-2.5 h-2.5 rounded-full bg-indigo-600"></span>
            <span className="text-xs font-black text-slate-700 uppercase tracking-wider">Fase I: Comunicações e Proposta de Inquérito</span>
          </div>
          
          <div className="space-y-3">
            {step1Checkboxes.map((item) => {
              const checked = mediocreFases[item.key as keyof typeof mediocreFases];
              return (
                <div key={item.key} className="p-3 bg-white rounded-xl border border-slate-200 space-y-2">
                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <input 
                      type="checkbox"
                      className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-600 cursor-pointer shrink-0 mt-0.5"
                      checked={checked}
                      onChange={() => {
                        handleCheckboxToggle(item.key, checked, (next) => {
                          setMediocreFases(prev => ({ ...prev, [item.key]: next }));
                        });
                      }}
                    />
                    <span className="text-xs font-bold text-slate-850 block mt-0.5">{item.label}</span>
                  </label>
                  {checked && (
                    <div className="pl-7 flex items-center gap-2">
                      <label className="text-[10px] font-bold text-indigo-600 border border-indigo-200 px-2 py-1 rounded bg-slate-50 hover:bg-slate-100 cursor-pointer flex items-center gap-1">
                        <Paperclip size={10} />
                        <span>Anexar Comprovativo</span>
                        <input 
                          type="file" 
                          multiple 
                          onChange={(e) => handleFileAttach(item.key, e.target.files)}
                          className="hidden" 
                        />
                      </label>
                      <span className="text-[9px] text-slate-400">({anexos[item.key]?.length || 0} ficheiros)</span>
                    </div>
                  )}
                  {renderDateAndFileList(item.key, checked)}
                </div>
              );
            })}
          </div>

          {/* Decisão sobre o Inquérito */}
          {mediocreFases.m1 && mediocreFases.m2 && mediocreFases.m3 && mediocreFases.m4 && (
            <motion.div initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} className="pt-3 border-t border-slate-200 space-y-3">
              <label className="block text-xs font-black text-slate-850">Deliberação: Instauração de Inquérito?</label>
              <div className="flex gap-4">
                <button 
                  type="button" 
                  onClick={() => {
                    setDecisionWithDate('decisaoInquerito', 'sim', setDecisaoInquerito);
                    setArquivado(false);
                  }}
                  className={`flex-1 py-2.5 text-xs font-black rounded-lg border transition ${
                    decisaoInquerito === 'sim' ? 'bg-indigo-700 text-white border-indigo-700 shadow-xs' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Sim (Instaurar Inquérito)
                </button>
                <button 
                  type="button" 
                  onClick={() => {
                    setDecisionWithDate('decisaoInquerito', 'nao', setDecisaoInquerito);
                    setArquivado(true);
                  }}
                  className={`flex-1 py-2.5 text-xs font-black rounded-lg border transition ${
                    decisaoInquerito === 'nao' ? 'bg-red-600 text-white border-red-600 shadow-xs' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Não (Arquivar Processo)
                </button>
              </div>
              {decisaoInquerito && renderDateField('decisaoInquerito')}
            </motion.div>
          )}
        </div>

        {/* FASE B: Condução de Inquérito e Proposta de Processo Disciplinar */}
        {decisaoInquerito === 'sim' && !arquivado && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-600"></span>
              <span className="text-xs font-black text-slate-700 uppercase tracking-wider">Fase II: Condução e Avaliação de Inquérito</span>
            </div>

            <div className="space-y-3">
              {step2Checkboxes.map((item) => {
                const checked = mediocreFases[item.key as keyof typeof mediocreFases];
                return (
                  <div key={item.key} className="p-3 bg-white rounded-xl border border-slate-200 space-y-2">
                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                      <input 
                        type="checkbox"
                        className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-600 cursor-pointer shrink-0 mt-0.5"
                        checked={checked}
                        onChange={() => {
                          handleCheckboxToggle(item.key, checked, (next) => {
                            setMediocreFases(prev => ({ ...prev, [item.key]: next }));
                          });
                        }}
                      />
                      <span className="text-xs font-bold text-slate-850 block mt-0.5">{item.label}</span>
                    </label>
                    {checked && (
                      <div className="pl-7 flex items-center gap-2">
                        <label className="text-[10px] font-bold text-indigo-600 border border-indigo-200 px-2 py-1 rounded bg-slate-50 hover:bg-slate-100 cursor-pointer flex items-center gap-1">
                          <Paperclip size={10} />
                          <span>Anexar Comprovativo</span>
                          <input 
                            type="file" 
                            multiple 
                            onChange={(e) => handleFileAttach(item.key, e.target.files)}
                            className="hidden" 
                          />
                        </label>
                        <span className="text-[9px] text-slate-400">({anexos[item.key]?.length || 0} ficheiros)</span>
                      </div>
                    )}
                    {renderDateAndFileList(item.key, checked)}
                  </div>
                );
              })}
            </div>

            {/* Decisão sobre o Processo Disciplinar */}
            {mediocreFases.m5 && mediocreFases.m6 && mediocreFases.m7 && (
              <motion.div initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} className="pt-3 border-t border-slate-200 space-y-3">
                <label className="block text-xs font-black text-slate-850">Deliberação: Instauração de Processo Disciplinar?</label>
                <div className="flex gap-4">
                  <button 
                    type="button" 
                    onClick={() => {
                      setDecisionWithDate('decisaoDisciplinar', 'sim', setDecisaoDisciplinar);
                      setArquivado(false);
                    }}
                    className={`flex-1 py-2.5 text-xs font-black rounded-lg border transition ${
                      decisaoDisciplinar === 'sim' ? 'bg-indigo-700 text-white border-indigo-700 shadow-xs' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Sim (Instaurar Disciplinar)
                  </button>
                  <button 
                    type="button" 
                    onClick={() => {
                      setDecisionWithDate('decisaoDisciplinar', 'nao', setDecisaoDisciplinar);
                      setArquivado(true);
                    }}
                    className={`flex-1 py-2.5 text-xs font-black rounded-lg border transition ${
                      decisaoDisciplinar === 'nao' ? 'bg-red-600 text-white border-red-600 shadow-xs' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Não (Arquivar Processo)
                  </button>
                </div>
                {decisaoDisciplinar && renderDateField('decisaoDisciplinar')}
              </motion.div>
            )}
          </motion.div>
        )}

        {/* FASE C: Autuação Disciplinar e Envio ao Instrutor */}
        {decisaoDisciplinar === 'sim' && !arquivado && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-600"></span>
              <span className="text-xs font-black text-slate-700 uppercase tracking-wider">Fase III: Autuação e Início da Instrução</span>
            </div>

            <div className="space-y-3">
              {step3Checkboxes.map((item) => {
                const checked = mediocreFases[item.key as keyof typeof mediocreFases];
                return (
                  <div key={item.key} className="p-3 bg-white rounded-xl border border-slate-200 space-y-2">
                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                      <input 
                        type="checkbox"
                        className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-600 cursor-pointer shrink-0 mt-0.5"
                        checked={checked}
                        onChange={() => {
                          handleCheckboxToggle(item.key, checked, (next) => {
                            setMediocreFases(prev => ({ ...prev, [item.key]: next }));
                            // Sync with i1, i2, i3 and auto-start instruction when m11 is checked
                            if (item.key === 'm9') {
                              setInstrucaoFases(prev2 => ({ ...prev2, i1: next }));
                              if (next && !datasAtos['i1']) {
                                setDatasAtos(prevD => ({ ...prevD, i1: getTodayString() }));
                              }
                            } else if (item.key === 'm10') {
                              setInstrucaoFases(prev2 => ({ ...prev2, i2: next }));
                              if (next && !datasAtos['i2']) {
                                setDatasAtos(prevD => ({ ...prevD, i2: getTodayString() }));
                              }
                            } else if (item.key === 'm11') {
                              setInstrucaoFases(prev2 => ({ ...prev2, i3: next }));
                              if (next && !datasAtos['i3']) {
                                setDatasAtos(prevD => ({ ...prevD, i3: getTodayString() }));
                              }
                              if (next) {
                                setIniciarInstrucao(true);
                              } else {
                                setIniciarInstrucao(false);
                              }
                            }
                          });
                        }}
                      />
                      <span className="text-xs font-bold text-slate-850 block mt-0.5">{item.label}</span>
                    </label>
                    {checked && (
                      <div className="pl-7 flex items-center gap-2">
                        <label className="text-[10px] font-bold text-indigo-600 border border-indigo-200 px-2 py-1 rounded bg-slate-50 hover:bg-slate-100 cursor-pointer flex items-center gap-1">
                          <Paperclip size={10} />
                          <span>Anexar Comprovativo</span>
                          <input 
                            type="file" 
                            multiple 
                            onChange={(e) => handleFileAttach(item.key, e.target.files)}
                            className="hidden" 
                          />
                        </label>
                        <span className="text-[9px] text-slate-400">({anexos[item.key]?.length || 0} ficheiros)</span>
                      </div>
                    )}
                    {renderDateAndFileList(item.key, checked)}
                  </div>
                );
              })}
            </div>

            {/* Mensagem de Transição para Instrução */}
            {mediocreFases.m8 && mediocreFases.m9 && mediocreFases.m10 && mediocreFases.m11 && (
              <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="p-4 bg-green-50 rounded-xl border border-green-200 text-center space-y-2">
                <Check className="mx-auto text-green-600" size={24} />
                <p className="text-xs font-black text-slate-800">Inquérito e Autuação Concluídos!</p>
                <p className="text-[10px] text-slate-500 font-semibold">O processo transitou oficialmente para a fase de instrução (recolha de diligências e audição do arguido).</p>
                {viewMode === 'wizard' && (
                  <button
                    type="button"
                    onClick={() => {
                      setStep(3);
                      setInnerSubStep(3); // Go straight to Diligências!
                    }}
                    className="mt-2 px-4 py-2 bg-indigo-700 hover:bg-indigo-800 text-white font-extrabold text-[10px] rounded-lg tracking-wider uppercase transition shadow-xs"
                  >
                    Prosseguir para Diligências da Instrução
                  </button>
                )}
              </motion.div>
            )}
          </motion.div>
        )}
      </div>
    );
  };

  const renderParticipacaoFlow = () => {
    const step1Checkboxes = [
      { label: 'Registo na Secretaria e remessa para Departamento Legal', key: 'p1' },
      { label: 'Departamento Legal emite parecer', key: 'p2' },
      { label: 'Remessa para o Secretário-Geral', key: 'p3' },
      { label: 'Presidente do CSMJ toma conhecimento', key: 'p4' },
      { label: 'Presidente convoca Plenário/Comissão Permanente para decidir a instauração de um processo disciplinar', key: 'p5' },
    ];

    const step2Checkboxes = [
      { label: 'Instauração de um processo disciplinar', key: 'p6' },
      { label: 'Remetido para Departamento Legal para autuação', key: 'i1' },
      { label: 'Enviado para instrutor', key: 'i2' },
      { label: 'Instrutor comunica ao CSMJ e ao arguido que recebeu o processo - Inicio da instrução', key: 'i3' },
    ];

    return (
      <div className="space-y-6">
        {/* Escolha do Canal de Participação */}
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <span className="w-2.5 h-2.5 rounded-full bg-indigo-600"></span>
            <span className="text-xs font-black text-slate-700 uppercase tracking-wider">Canal de Participação Espontânea</span>
          </div>
          <div className="flex gap-4">
            <button 
              type="button" 
              onClick={() => setFacto({ ...facto, detalhe: 'No CSMJ' })}
              className={`flex-1 py-2.5 text-xs font-black rounded-lg border transition ${
                facto.detalhe === 'No CSMJ' ? 'bg-indigo-700 text-white border-indigo-700 shadow-xs' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              No CSMJ
            </button>
            <button 
              type="button" 
              onClick={() => setFacto({ ...facto, detalhe: 'Em outra entidade' })}
              className={`flex-1 py-2.5 text-xs font-black rounded-lg border transition ${
                facto.detalhe === 'Em outra entidade' ? 'bg-indigo-700 text-white border-indigo-700 shadow-xs' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Em outra entidade
            </button>
          </div>
        </div>

        {/* Exibir o fluxo somente após selecionar o detalhe (No CSMJ ou Em outra entidade) */}
        {facto.detalhe && (facto.detalhe === 'No CSMJ' || facto.detalhe === 'Em outra entidade') ? (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            {/* FASE I: Parecer e Convocação */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-600"></span>
                <span className="text-xs font-black text-slate-700 uppercase tracking-wider">Fase I: Admissão e Parecer Prévio</span>
              </div>
              
              <div className="space-y-3">
                {step1Checkboxes.map((item) => {
                  const checked = participacaoFases[item.key as keyof typeof participacaoFases] || false;
                  return (
                    <div key={item.key} className="p-3 bg-white rounded-xl border border-slate-200 space-y-2">
                      <label className="flex items-start gap-2.5 cursor-pointer select-none">
                        <input 
                          type="checkbox"
                          className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-600 cursor-pointer shrink-0 mt-0.5"
                          checked={checked}
                          onChange={() => {
                            handleCheckboxToggle(item.key, checked, (next) => {
                              setParticipacaoFases(prev => ({ ...prev, [item.key]: next }));
                            });
                          }}
                        />
                        <span className="text-xs font-bold text-slate-850 block mt-0.5">{item.label}</span>
                      </label>
                      {checked && (
                        <div className="pl-7 flex items-center gap-2">
                          <label className="text-[10px] font-bold text-indigo-600 border border-indigo-200 px-2 py-1 rounded bg-slate-50 hover:bg-slate-100 cursor-pointer flex items-center gap-1">
                            <Paperclip size={10} />
                            <span>Anexar Comprovativo</span>
                            <input 
                              type="file" 
                              multiple 
                              onChange={(e) => handleFileAttach(item.key, e.target.files)}
                              className="hidden" 
                            />
                          </label>
                          <span className="text-[9px] text-slate-400">({anexos[item.key]?.length || 0} ficheiros)</span>
                        </div>
                      )}
                      {renderDateAndFileList(item.key, checked)}
                    </div>
                  );
                })}
              </div>

              {/* Opção de Deliberação */}
              {participacaoFases.p1 && participacaoFases.p2 && participacaoFases.p3 && participacaoFases.p4 && participacaoFases.p5 && (
                <motion.div initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} className="pt-3 border-t border-slate-200 space-y-3">
                  <label className="block text-xs font-black text-slate-850">Opção de Deliberação Plenária:</label>
                  <div className="flex gap-4">
                    <button 
                      type="button" 
                      onClick={() => {
                        setDecisionWithDate('decisaoParticipacao', 'sim', setDecisaoParticipacao);
                        setArquivado(false);
                      }}
                      className={`flex-1 py-2.5 text-xs font-black rounded-lg border transition ${
                        decisaoParticipacao === 'sim' ? 'bg-indigo-700 text-white border-indigo-700 shadow-xs' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      Decisão de instauração de processo disciplinar
                    </button>
                    <button 
                      type="button" 
                      onClick={() => {
                        setDecisionWithDate('decisaoParticipacao', 'nao', setDecisaoParticipacao);
                        setArquivado(true);
                      }}
                      className={`flex-1 py-2.5 text-xs font-black rounded-lg border transition ${
                        decisaoParticipacao === 'nao' ? 'bg-red-600 text-white border-red-600 shadow-xs' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      Decisão de não instauração de processo disciplinar
                    </button>
                  </div>
                  {decisaoParticipacao && renderDateField('decisaoParticipacao')}
                </motion.div>
              )}
            </div>

            {/* FASE II: Instauração, Autuação, e Envio ao Instrutor */}
            {decisaoParticipacao === 'sim' && !arquivado && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-600"></span>
                  <span className="text-xs font-black text-slate-700 uppercase tracking-wider">Fase II: Autuação e Início da Instrução</span>
                </div>

                <div className="space-y-3">
                  {step2Checkboxes.map((item) => {
                    const checked = item.key === 'p6' 
                      ? participacaoFases.p6 
                      : instrucaoFases[item.key as keyof typeof instrucaoFases];
                    return (
                      <div key={item.key} className="p-3 bg-white rounded-xl border border-slate-200 space-y-2">
                        <label className="flex items-start gap-2.5 cursor-pointer select-none">
                          <input 
                            type="checkbox"
                            className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-600 cursor-pointer shrink-0 mt-0.5"
                            checked={checked}
                            onChange={() => {
                              handleCheckboxToggle(item.key, checked, (next) => {
                                if (item.key === 'p6') {
                                  setParticipacaoFases(prev => ({ ...prev, p6: next }));
                                } else {
                                  setInstrucaoFases(prev => ({ ...prev, [item.key]: next }));
                                  if (item.key === 'i3') {
                                    if (next) {
                                      setIniciarInstrucao(true);
                                    } else {
                                      setIniciarInstrucao(false);
                                    }
                                  }
                                }
                              });
                            }}
                          />
                          <span className="text-xs font-bold text-slate-850 block mt-0.5">{item.label}</span>
                        </label>
                        {checked && (
                          <div className="pl-7 flex items-center gap-2">
                            <label className="text-[10px] font-bold text-indigo-600 border border-indigo-200 px-2 py-1 rounded bg-slate-50 hover:bg-slate-100 cursor-pointer flex items-center gap-1">
                              <Paperclip size={10} />
                              <span>Anexar Comprovativo</span>
                              <input 
                                type="file" 
                                multiple 
                                onChange={(e) => handleFileAttach(item.key, e.target.files)}
                                className="hidden" 
                              />
                            </label>
                            <span className="text-[9px] text-slate-400">({anexos[item.key]?.length || 0} ficheiros)</span>
                          </div>
                        )}
                        {renderDateAndFileList(item.key, checked)}
                      </div>
                    );
                  })}
                </div>

                {/* Mensagem de Transição para Instrução */}
                {participacaoFases.p6 && instrucaoFases.i1 && instrucaoFases.i2 && instrucaoFases.i3 && (
                  <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="p-4 bg-green-50 rounded-xl border border-green-200 text-center space-y-2">
                    <Check className="mx-auto text-green-600" size={24} />
                    <p className="text-xs font-black text-slate-800">Processo e Autuação Disciplinar Concluídos!</p>
                    <p className="text-[10px] text-slate-500 font-semibold">O processo transitou oficialmente para a fase de instrução (recolha de diligências e audição do arguido).</p>
                    {viewMode === 'wizard' && (
                      <button
                        type="button"
                        onClick={() => {
                          setStep(3);
                          setInnerSubStep(3); // Go straight to Diligências!
                        }}
                        className="mt-2 px-4 py-2 bg-indigo-700 hover:bg-indigo-800 text-white font-extrabold text-[10px] rounded-lg tracking-wider uppercase transition shadow-xs"
                      >
                        Prosseguir para Diligências da Instrução
                      </button>
                    )}
                  </motion.div>
                )}
              </motion.div>
            )}
          </motion.div>
        ) : (
          <div className="text-center p-6 bg-slate-50 rounded-2xl border border-slate-200">
            <p className="text-xs font-bold text-slate-500">Selecione uma das opções acima (No CSMJ ou Em outra entidade) para carregar o respetivo fluxo de participação espontânea.</p>
          </div>
        )}
      </div>
    );
  };

  const renderCsmjFlow = () => {
    const step1Checkboxes = [
      { label: 'Presidente do CSMJ toma conhecimento', key: 'c1' },
      { label: 'Presidente convoca Plenário/Comissão Permanente para decidir a instauração de um processo disciplinar', key: 'c2' },
    ];

    const step2Checkboxes = [
      { label: 'Instauração de um processo disciplinar', key: 'c3' },
      { label: 'Remetido para Departamento Legal para autuação', key: 'i1' },
      { label: 'Enviado para instrutor', key: 'i2' },
      { label: 'Instrutor comunica ao CSMJ e ao arguido que recebeu o processo - Inicio da instrução', key: 'i3' },
    ];

    return (
      <div className="space-y-6">
        {/* FASE A: Conhecimento e Convocação */}
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <span className="w-2.5 h-2.5 rounded-full bg-indigo-600"></span>
            <span className="text-xs font-black text-slate-700 uppercase tracking-wider">Fase I: Conhecimento e Convocação</span>
          </div>
          
          <div className="space-y-3">
            {step1Checkboxes.map((item) => {
              const checked = csmjFases[item.key as keyof typeof csmjFases] || false;
              return (
                <div key={item.key} className="p-3 bg-white rounded-xl border border-slate-200 space-y-2">
                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <input 
                      type="checkbox"
                      className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-600 cursor-pointer shrink-0 mt-0.5"
                      checked={checked}
                      onChange={() => {
                        handleCheckboxToggle(item.key, checked, (next) => {
                          setCsmjFases(prev => ({ ...prev, [item.key]: next }));
                        });
                      }}
                    />
                    <span className="text-xs font-bold text-slate-850 block mt-0.5">{item.label}</span>
                  </label>
                  {checked && (
                    <div className="pl-7 flex items-center gap-2">
                      <label className="text-[10px] font-bold text-indigo-600 border border-indigo-200 px-2 py-1 rounded bg-slate-50 hover:bg-slate-100 cursor-pointer flex items-center gap-1">
                        <Paperclip size={10} />
                        <span>Anexar Comprovativo / Documento</span>
                        <input 
                          type="file" 
                          multiple 
                          onChange={(e) => handleFileAttach(item.key, e.target.files)}
                          className="hidden" 
                        />
                      </label>
                      <span className="text-[9px] text-slate-400">({anexos[item.key]?.length || 0} ficheiros)</span>
                    </div>
                  )}
                  {renderDateAndFileList(item.key, checked)}
                </div>
              );
            })}
          </div>

          {/* Opção de Deliberação */}
          {csmjFases.c1 && csmjFases.c2 && (
            <motion.div initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} className="pt-3 border-t border-slate-200 space-y-3">
              <label className="block text-xs font-black text-slate-850">Opção de Deliberação Plenária:</label>
              <div className="flex gap-4">
                <button 
                  type="button" 
                  onClick={() => {
                    setDecisionWithDate('decisaoCsmj', 'sim', setDecisaoCsmj);
                    setArquivado(false);
                  }}
                  className={`flex-1 py-2.5 text-xs font-black rounded-lg border transition ${
                    decisaoCsmj === 'sim' ? 'bg-indigo-700 text-white border-indigo-700 shadow-xs' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Decisão de instauração de processo disciplinar
                </button>
                <button 
                  type="button" 
                  onClick={() => {
                    setDecisionWithDate('decisaoCsmj', 'nao', setDecisaoCsmj);
                    setArquivado(true);
                  }}
                  className={`flex-1 py-2.5 text-xs font-black rounded-lg border transition ${
                    decisaoCsmj === 'nao' ? 'bg-red-600 text-white border-red-600 shadow-xs' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Decisão de não instauração de processo disciplinar
                </button>
              </div>
              {decisaoCsmj && renderDateField('decisaoCsmj')}
            </motion.div>
          )}
        </div>

        {/* FASE B: Instauração, Autuação, e Envio ao Instrutor */}
        {decisaoCsmj === 'sim' && !arquivado && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-600"></span>
              <span className="text-xs font-black text-slate-700 uppercase tracking-wider">Fase II: Autuação e Início da Instrução</span>
            </div>

            <div className="space-y-3">
              {step2Checkboxes.map((item) => {
                const checked = item.key === 'c3' 
                  ? csmjFases.c3 
                  : instrucaoFases[item.key as keyof typeof instrucaoFases];
                return (
                  <div key={item.key} className="p-3 bg-white rounded-xl border border-slate-200 space-y-2">
                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                      <input 
                        type="checkbox"
                        className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-600 cursor-pointer shrink-0 mt-0.5"
                        checked={checked}
                        onChange={() => {
                          handleCheckboxToggle(item.key, checked, (next) => {
                            if (item.key === 'c3') {
                              setCsmjFases(prev => ({ ...prev, c3: next }));
                            } else {
                              setInstrucaoFases(prev => ({ ...prev, [item.key]: next }));
                              if (item.key === 'i3') {
                                if (next) {
                                  setIniciarInstrucao(true);
                                } else {
                                  setIniciarInstrucao(false);
                                }
                              }
                            }
                          });
                        }}
                      />
                      <span className="text-xs font-bold text-slate-850 block mt-0.5">{item.label}</span>
                    </label>
                    {checked && (
                      <div className="pl-7 flex items-center gap-2">
                        <label className="text-[10px] font-bold text-indigo-600 border border-indigo-200 px-2 py-1 rounded bg-slate-50 hover:bg-slate-100 cursor-pointer flex items-center gap-1">
                          <Paperclip size={10} />
                          <span>Anexar Comprovativo</span>
                          <input 
                            type="file" 
                            multiple 
                            onChange={(e) => handleFileAttach(item.key, e.target.files)}
                            className="hidden" 
                          />
                        </label>
                        <span className="text-[9px] text-slate-400">({anexos[item.key]?.length || 0} ficheiros)</span>
                      </div>
                    )}
                    {renderDateAndFileList(item.key, checked)}
                  </div>
                );
              })}
            </div>

            {/* Mensagem de Transição para Instrução */}
            {csmjFases.c3 && instrucaoFases.i1 && instrucaoFases.i2 && instrucaoFases.i3 && (
              <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="p-4 bg-green-50 rounded-xl border border-green-200 text-center space-y-2">
                <Check className="mx-auto text-green-600" size={24} />
                <p className="text-xs font-black text-slate-800">Processo e Autuação Disciplinar Concluídos!</p>
                <p className="text-[10px] text-slate-500 font-semibold">O processo transitou oficialmente para a fase de instrução (recolha de diligências e audição do arguido).</p>
                {viewMode === 'wizard' && (
                  <button
                    type="button"
                    onClick={() => {
                      setStep(3);
                      setInnerSubStep(3); // Go straight to Diligências!
                    }}
                    className="mt-2 px-4 py-2 bg-indigo-700 hover:bg-indigo-800 text-white font-extrabold text-[10px] rounded-lg tracking-wider uppercase transition shadow-xs"
                  >
                    Prosseguir para Diligências da Instrução
                  </button>
                )}
              </motion.div>
            )}
          </motion.div>
        )}
      </div>
    );
  };

  const renderInspecaoFlow = () => {
    // Checkboxes definition
    const step1Checkboxes = [
      { label: 'Inspetor comunica ao Inspetor-Geral', key: 'f1' },
      { label: 'Inspetor-Geral comunica ao Presidente do CSMJ', key: 'f2' },
      { label: 'Presidente do CSMJ toma conhecimento', key: 'f2_1' },
      { label: 'Presidente convoca Plenário/Comissão Permanente para decidir a instauração de um processo disciplinar', key: 'f3' },
    ];

    const step2Checkboxes = [
      { label: 'Instauração de um processo disciplinar', key: 'f4' },
      { label: 'Remetido para Departamento Legal para autuação', key: 'i1' },
      { label: 'Enviado para instrutor', key: 'i2' },
      { label: 'Instrutor comunica ao CSMJ e ao arguido que recebeu o processo - Inicio da instrução', key: 'i3' },
    ];

    return (
      <div className="space-y-6">
        {/* FASE A: Comunicações e Convocação */}
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <span className="w-2.5 h-2.5 rounded-full bg-indigo-600"></span>
            <span className="text-xs font-black text-slate-700 uppercase tracking-wider">Fase I: Comunicações e Proposta de Processo Disciplinar</span>
          </div>
          
          <div className="space-y-3">
            {step1Checkboxes.map((item) => {
              const checked = inspecaoFases[item.key as keyof typeof inspecaoFases];
              return (
                <div key={item.key} className="p-3 bg-white rounded-xl border border-slate-200 space-y-2">
                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <input 
                      type="checkbox"
                      className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-600 cursor-pointer shrink-0 mt-0.5"
                      checked={checked}
                      onChange={() => {
                        handleCheckboxToggle(item.key, checked, (next) => {
                          setInspecaoFases(prev => ({ ...prev, [item.key]: next }));
                        });
                      }}
                    />
                    <span className="text-xs font-bold text-slate-850 block mt-0.5">{item.label}</span>
                  </label>
                  {checked && (
                    <div className="pl-7 flex items-center gap-2">
                      <label className="text-[10px] font-bold text-indigo-600 border border-indigo-200 px-2 py-1 rounded bg-slate-50 hover:bg-slate-100 cursor-pointer flex items-center gap-1">
                        <Paperclip size={10} />
                        <span>Anexar Comprovativo</span>
                        <input 
                          type="file" 
                          multiple 
                          onChange={(e) => handleFileAttach(item.key, e.target.files)}
                          className="hidden" 
                        />
                      </label>
                      <span className="text-[9px] text-slate-400">({anexos[item.key]?.length || 0} ficheiros)</span>
                    </div>
                  )}
                  {renderDateAndFileList(item.key, checked)}
                </div>
              );
            })}
          </div>

          {/* Decisão sobre a instauração de processo disciplinar */}
          {inspecaoFases.f1 && inspecaoFases.f2 && inspecaoFases.f2_1 && inspecaoFases.f3 && (
            <motion.div initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} className="pt-3 border-t border-slate-200 space-y-3">
              <label className="block text-xs font-black text-slate-850">Opção de Deliberação Plenária:</label>
              <div className="flex gap-4">
                <button 
                  type="button" 
                  onClick={() => {
                    setDecisionWithDate('decisaoInspecao', 'sim', setDecisaoInspecao);
                    setArquivado(false);
                  }}
                  className={`flex-1 py-2.5 text-xs font-black rounded-lg border transition ${
                    decisaoInspecao === 'sim' ? 'bg-indigo-700 text-white border-indigo-700 shadow-xs' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Decisão de instauração de processo disciplinar
                </button>
                <button 
                  type="button" 
                  onClick={() => {
                    setDecisionWithDate('decisaoInspecao', 'nao', setDecisaoInspecao);
                    setArquivado(true);
                  }}
                  className={`flex-1 py-2.5 text-xs font-black rounded-lg border transition ${
                    decisaoInspecao === 'nao' ? 'bg-red-600 text-white border-red-600 shadow-xs' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Decisão de não instauração de processo disciplinar
                </button>
              </div>
              {decisaoInspecao && renderDateField('decisaoInspecao')}
            </motion.div>
          )}
        </div>

        {/* FASE B: Instauração, Autuação, e Envio ao Instrutor */}
        {decisaoInspecao === 'sim' && !arquivado && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-600"></span>
              <span className="text-xs font-black text-slate-700 uppercase tracking-wider">Fase II: Autuação e Início da Instrução</span>
            </div>

            <div className="space-y-3">
              {step2Checkboxes.map((item) => {
                const checked = item.key === 'f4' 
                  ? inspecaoFases.f4 
                  : instrucaoFases[item.key as keyof typeof instrucaoFases];
                return (
                  <div key={item.key} className="p-3 bg-white rounded-xl border border-slate-200 space-y-2">
                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                      <input 
                        type="checkbox"
                        className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-600 cursor-pointer shrink-0 mt-0.5"
                        checked={checked}
                        onChange={() => {
                          handleCheckboxToggle(item.key, checked, (next) => {
                            if (item.key === 'f4') {
                              setInspecaoFases(prev => ({ ...prev, f4: next }));
                            } else {
                              setInstrucaoFases(prev => ({ ...prev, [item.key]: next }));
                              if (item.key === 'i3') {
                                if (next) {
                                  setIniciarInstrucao(true);
                                } else {
                                  setIniciarInstrucao(false);
                                }
                              }
                            }
                          });
                        }}
                      />
                      <span className="text-xs font-bold text-slate-850 block mt-0.5">{item.label}</span>
                    </label>
                    {checked && (
                      <div className="pl-7 flex items-center gap-2">
                        <label className="text-[10px] font-bold text-indigo-600 border border-indigo-200 px-2 py-1 rounded bg-slate-50 hover:bg-slate-100 cursor-pointer flex items-center gap-1">
                          <Paperclip size={10} />
                          <span>Anexar Comprovativo</span>
                          <input 
                            type="file" 
                            multiple 
                            onChange={(e) => handleFileAttach(item.key, e.target.files)}
                            className="hidden" 
                          />
                        </label>
                        <span className="text-[9px] text-slate-400">({anexos[item.key]?.length || 0} ficheiros)</span>
                      </div>
                    )}
                    {renderDateAndFileList(item.key, checked)}
                  </div>
                );
              })}
            </div>

            {/* Mensagem de Transição para Instrução */}
            {inspecaoFases.f4 && instrucaoFases.i1 && instrucaoFases.i2 && instrucaoFases.i3 && (
              <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="p-4 bg-green-50 rounded-xl border border-green-200 text-center space-y-2">
                <Check className="mx-auto text-green-600" size={24} />
                <p className="text-xs font-black text-slate-800">Processo e Autuação Disciplinar Concluídos!</p>
                <p className="text-[10px] text-slate-500 font-semibold">O processo transitou oficialmente para a fase de instrução (recolha de diligências e audição do arguido).</p>
                {viewMode === 'wizard' && (
                  <button
                    type="button"
                    onClick={() => {
                      setStep(3);
                      setInnerSubStep(3); // Go straight to Diligências!
                    }}
                    className="mt-2 px-4 py-2 bg-indigo-700 hover:bg-indigo-800 text-white font-extrabold text-[10px] rounded-lg tracking-wider uppercase transition shadow-xs"
                  >
                    Prosseguir para Diligências da Instrução
                  </button>
                )}
              </motion.div>
            )}
          </motion.div>
        )}
      </div>
    );
  };

  // Core save function
  const handleSaveProgress = async (exitAfterSave = false) => {
    if (!numeroProcesso.trim()) {
      alert('Por favor, indique o número do processo antes de gravar.');
      return;
    }
    if (!arguido.nome.trim()) {
      alert('Por favor, indique o nome do arguido antes de gravar.');
      return;
    }

    try {
      setSaveStatus('A gravar...');

      // Dynamically compute the correct step and substep based on progress
      let calculatedStep = step;
      const n1Completed = !!(numeroProcesso.trim() && arguido.nome.trim());
      const n2Completed = !!(facto.tipo && (facto.tipo === 'Conhecimento direto do CSMJ' || facto.detalhe));
      if (n1Completed && n2Completed) {
        calculatedStep = 3;
      } else if (n1Completed) {
        calculatedStep = Math.max(calculatedStep, 2);
      }
      const finalStep = Math.max(maxStep, step, calculatedStep);

      const procData: Processo = {
        numeroProcesso: numeroProcesso.trim(),
        dataProcesso,
        nomeArguido: arguido.nome,
        nuitArguido: arguido.nuit,
        cargoArguido: arguido.cargoArguido,
        tribunal: arguido.tribunal || '',
        instrutorId,
        instrutorNome,
        step: finalStep,
        tipoFacto: facto.tipo,
        detalheFacto: facto.detalhe,
        decisao,
        arquivado,
        csmjFase,
        instrucaoFases,
        iniciarInstrucao,
        diligenciasInstrutor,
        diligenciasArguido,
        diligenciasAceites,
        diligenciasNaoAceites,
        recursoArguidoChoice,
        recursoDecisaoInstrutor,
        decisaoRecurso,
        diligenciasDeterminadasRecurso,
        // Conclusão da Instrução
        conclusaoIndicios,
        relatorioFinal,
        apresentacaoDL,
        acusaoElaboracao,
        acusaoEnviada,
        acusaoConstituirDefesa,
        acusaoApresentacaoDefesa,
        acusaoRelatorioFinal,
        acusaoApresentacaoDL,
        dlInconsistencias: conclusaoIndicios === 'existem' ? (dlCycles[0]?.inconsistencias || null) : dlInconsistencias,
        dlRemessaPlenario: conclusaoIndicios === 'existem' ? (dlCycles[0]?.remessaPlenario || false) : dlRemessaPlenario,
        dlDecideDevolucao: conclusaoIndicios === 'existem' ? (dlCycles[0]?.decideDevolucao || false) : dlDecideDevolucao,
        dlDevolucaoInstrutor: conclusaoIndicios === 'existem' ? (dlCycles[0]?.devolucaoInstrutor || false) : dlDevolucaoInstrutor,
        dlSanaInconsistencia: conclusaoIndicios === 'existem' ? (dlCycles[0]?.sanaInconsistencia || false) : dlSanaInconsistencia,
        dlCycles: conclusaoIndicios === 'existem' ? dlCycles : [
          {
            id: dlCycles[0]?.id || 'cycle_1',
            inconsistencias: dlInconsistencias,
            remessaPlenario: dlRemessaPlenario,
            decideDevolucao: dlDecideDevolucao,
            devolucaoInstrutor: dlDevolucaoInstrutor,
            sanaInconsistencia: dlSanaInconsistencia,
          },
          ...dlCycles.slice(1)
        ],
        faseSeguinteParecer,
        faseSeguinteEnvioPres,
        faseSeguinteConvocacao,
        convocaoDecisao,
        comunicacaoArguido,
        sancoesAplicadas,
        inspecaoFases,
        decisaoInspecao,
        csmjFases,
        decisaoCsmj,
        participacaoFases,
        decisaoParticipacao,
        mediocreFases,
        decisaoInquerito,
        decisaoDisciplinar,
        anexos,
        deletedAnexos,
        datasAtos,
        innerSubStep: innerSubStep, // temporary fallback
        status: 'draft',
        updatedAt: Date.now(),
      };

      let calculatedSubStep = innerSubStep;
      const nodes = getTimelineNodes(procData);
      const firstActive = nodes.find(n => !n.completed && !n.locked);
      if (firstActive) {
        if (firstActive.key === 'decisao') calculatedSubStep = 1;
        else if (firstActive.key === 'instrucao-pre') calculatedSubStep = 2;
        else if (firstActive.key === 'diligencias') calculatedSubStep = 3;
        else if (firstActive.key === 'conclusao') calculatedSubStep = 4;
        else if (firstActive.key === 'inconsistencias-dl') calculatedSubStep = 4;
        else if (firstActive.key === 'plenario-final') calculatedSubStep = 4;
      }
      procData.innerSubStep = calculatedSubStep;

      if (activeProcessId) {
        procData.id = activeProcessId;
      }

      const savedId = await db.processos.put(procData);
      setActiveProcessId(savedId);

      // Save Arguido into local lookup list if not exists
      if (arguido.nome && arguido.nuit) {
        const existing = await db.arguidos.where('nuit').equals(arguido.nuit).first();
        if (!existing) {
          await db.arguidos.add({
            nome: arguido.nome,
            nuit: arguido.nuit,
            tribunal: arguido.tribunal || '',
            cargoArguido: arguido.cargoArguido,
          });
        }
      }

      setSaveStatus('Sucesso!');
      setTimeout(() => setSaveStatus(null), 2500);

      if (exitAfterSave) {
        onCancel();
      }
    } catch (err) {
      console.error('Erro ao gravar progresso:', err);
      setSaveStatus('Erro ao gravar');
    }
  };

  const handleNext = () => {
    if (step === 2 && (facto.tipo === 'Inspeção judicial' || facto.tipo === 'Conhecimento direto do CSMJ' || facto.tipo === 'Participação espontânea')) {
      setStep(3);
    } else {
      // Just finish
      handleSaveProgress(true);
    }
  };

  const getTimelineNodes = (proc?: Processo) => {
    const list: Array<{
      key: string;
      label: string;
      desc: string;
      completed: boolean;
      active: boolean;
      locked: boolean;
    }> = [];

    const localNumeroProcesso = (proc ? proc.numeroProcesso : numeroProcesso) || '';
    const localNomeArguido = (proc ? proc.nomeArguido : arguido.nome) || '';
    const localFactoTipo = proc ? proc.tipoFacto : facto.tipo;
    const localFactoDetalhe = proc ? proc.detalheFacto : facto.detalhe;
    const localDecisaoInquerito = proc ? proc.decisaoInquerito : decisaoInquerito;
    const localDecisaoDisciplinar = proc ? proc.decisaoDisciplinar : decisaoDisciplinar;
    const localMediocreFases = proc ? (proc.mediocreFases || { m1: false, m2: false, m3: false, m4: false, m5: false, m6: false, m7: false, m8: false, m9: false, m10: false, m11: false }) : mediocreFases;
    const localInspecaoFases = proc ? (proc.inspecaoFases || { f1: false, f2: false, f2_1: false, f3: false, f4: false }) : inspecaoFases;
    const localDecisaoInspecao = proc ? proc.decisaoInspecao : decisaoInspecao;
    const localCsmjFases = proc ? (proc.csmjFases || { c1: false, c2: false, c3: false }) : csmjFases;
    const localDecisaoCsmj = proc ? proc.decisaoCsmj : decisaoCsmj;
    const localParticipacaoFases = proc ? (proc.participacaoFases || { p1: false, p2: false, p3: false, p4: false, p5: false, p6: false }) : participacaoFases;
    const localDecisaoParticipacao = proc ? proc.decisaoParticipacao : decisaoParticipacao;
    const localDecisao = proc ? proc.decisao : decisao;
    const localIniciarInstrucao = proc ? proc.iniciarInstrucao : iniciarInstrucao;
    const localInstrucaoFases = proc ? (proc.instrucaoFases || { i1: false, i2: false, i3: false }) : instrucaoFases;
    const localDiligenciasInstrutor = proc ? proc.diligenciasInstrutor : diligenciasInstrutor;
    const localDiligenciasArguido = proc ? proc.diligenciasArguido : diligenciasArguido;
    const localConclusaoIndicios = proc ? proc.conclusaoIndicios : conclusaoIndicios;
    const localRelatorioFinal = proc ? proc.relatorioFinal : relatorioFinal;
    const localApresentacaoDL = proc ? proc.apresentacaoDL : apresentacaoDL;
    const localAcusaoApresentacaoDL = proc ? proc.acusaoApresentacaoDL : acusaoApresentacaoDL;
    const localDlCycles = proc ? (proc.dlCycles || []) : dlCycles;
    const localFaseSeguinteParecer = proc ? proc.faseSeguinteParecer : faseSeguinteParecer;
    const localFaseSeguinteEnvioPres = proc ? proc.faseSeguinteEnvioPres : faseSeguinteEnvioPres;
    const localFaseSeguinteConvocacao = proc ? proc.faseSeguinteConvocacao : faseSeguinteConvocacao;
    const localConvocaoDecisao = proc ? proc.convocaoDecisao : convocaoDecisao;
    const localComunicacaoArguido = proc ? proc.comunicacaoArguido : comunicacaoArguido;

    // Node 1: Autuação / Arguido
    const n1Completed = !!(localNumeroProcesso.trim() && localNomeArguido.trim());
    list.push({
      key: 'identificacao',
      label: '1. Autuação e Arguido',
      desc: 'Detalhes do processo, do arguido e indicação de instrutor.',
      completed: n1Completed,
      active: true,
      locked: false,
    });

    // Node 2: Via de Conhecimento
    const n2Completed = !!(localFactoTipo && (localFactoTipo === 'Conhecimento direto do CSMJ' || localFactoDetalhe));
    list.push({
      key: 'conhecimento',
      label: '2. Via de Conhecimento',
      desc: 'Como os factos chegaram ao CSMJ.',
      completed: n2Completed,
      active: n1Completed,
      locked: !n1Completed,
    });

    const isMediocreFlow = localFactoTipo === 'Inspeção judicial' && (
      localFactoDetalhe === 'Classificação final de medíocre' ||
      (localFactoDetalhe && (localFactoDetalhe.includes('Medíocre') || localFactoDetalhe.includes('medíocre')))
    );

    // Node 3: Deliberação e Instauração
    if (n2Completed) {
      if (isMediocreFlow) {
        const n3Completed = !!(
          localDecisaoInquerito === 'nao' ||
          localDecisaoDisciplinar === 'nao' ||
          (localDecisaoInquerito === 'sim' && localDecisaoDisciplinar === 'sim' && localMediocreFases.m11)
        );
        list.push({
          key: 'decisao',
          label: '3. Processo de Inquérito',
          desc: 'Apreciação da classificação de medíocre, inquérito e autuação disciplinar.',
          completed: n3Completed,
          active: true,
          locked: false,
        });
      } else if (localFactoTipo === 'Inspeção judicial' && localFactoDetalhe === 'Inspetor judicial deteta ou lhe foi comunicado') {
        const n3Completed = !!(localInspecaoFases.f1 && localInspecaoFases.f2 && localInspecaoFases.f3 && localDecisaoInspecao);
        list.push({
          key: 'decisao',
          label: '3. Comunicação e Decisão',
          desc: 'Fluxo de reportes da inspeção e deliberação do Plenário.',
          completed: n3Completed,
          active: true,
          locked: false,
        });
      } else if (localFactoTipo === 'Conhecimento direto do CSMJ') {
        const n3Completed = !!(localCsmjFases.c1 && localCsmjFases.c2 && localDecisaoCsmj);
        list.push({
          key: 'decisao',
          label: '3. Conhecimento e Decisão',
          desc: 'Fluxo de conhecimento e deliberação do Plenário.',
          completed: n3Completed,
          active: true,
          locked: false,
        });
      } else if (localFactoTipo === 'Participação espontânea') {
        const n3Completed = !!(localParticipacaoFases.p1 && localParticipacaoFases.p2 && localParticipacaoFases.p3 && localParticipacaoFases.p4 && localParticipacaoFases.p5 && localDecisaoParticipacao);
        list.push({
          key: 'decisao',
          label: '3. Participação e Decisão',
          desc: 'Acompanhamento do parecer e deliberação do Plenário.',
          completed: n3Completed,
          active: true,
          locked: false,
        });
      } else {
        const n3Completed = !!localDecisao;
        list.push({
          key: 'decisao',
          label: '3. Decisão de Instauração',
          desc: 'Deliberação do Plenário de instauração do processo disciplinar.',
          completed: n3Completed,
          active: true,
          locked: false,
        });
      }
    }

    // Node 4: Instrução Pré-Fase
    const hasInstructionBegan = isMediocreFlow
      ? (localDecisaoInquerito === 'sim' && localDecisaoDisciplinar === 'sim')
      : (localFactoTipo === 'Inspeção judicial' && localFactoDetalhe === 'Inspetor judicial deteta ou lhe é comunicado')
        ? (localDecisaoInspecao === 'sim')
        : (localFactoTipo === 'Conhecimento direto do CSMJ')
          ? (localDecisaoCsmj === 'sim')
          : (localFactoTipo === 'Participação espontânea')
            ? (localDecisaoParticipacao === 'sim')
            : (localDecisao === 'sim' || localDecisao === 'instrucao');

    const isArquivado = isMediocreFlow
      ? (localDecisaoInquerito === 'nao' || localDecisaoDisciplinar === 'nao')
      : (localFactoTipo === 'Inspeção judicial' && localFactoDetalhe === 'Inspetor judicial deteta ou lhe é comunicado')
        ? (localDecisaoInspecao === 'nao')
        : (localFactoTipo === 'Conhecimento direto do CSMJ')
          ? (localDecisaoCsmj === 'nao')
          : (localFactoTipo === 'Participação espontânea')
            ? (localDecisaoParticipacao === 'nao')
            : (localDecisao === 'nao');

    if (isArquivado) {
      list.push({
        key: 'arquivamento',
        label: 'Processo Arquivado',
        desc: 'O processo foi arquivado, terminando a tramitação.',
        completed: true,
        active: true,
        locked: false,
      });
    }

    if (hasInstructionBegan) {
      const n4Completed = isMediocreFlow 
        ? !!(localMediocreFases.m9 && localMediocreFases.m10 && localMediocreFases.m11 && localIniciarInstrucao) 
        : (localFactoTipo === 'Conhecimento direto do CSMJ')
          ? !!(localCsmjFases.c3 && localInstrucaoFases.i1 && localInstrucaoFases.i2 && localInstrucaoFases.i3 && localIniciarInstrucao)
          : (localFactoTipo === 'Participação espontânea')
            ? !!(localParticipacaoFases.p6 && localInstrucaoFases.i1 && localInstrucaoFases.i2 && localInstrucaoFases.i3 && localIniciarInstrucao)
            : !!(localInstrucaoFases.i1 && localInstrucaoFases.i2 && localInstrucaoFases.i3 && localIniciarInstrucao);
      list.push({
        key: 'instrucao-pre',
        label: '4. Atos de Instrução',
        desc: 'Autuação legal, envio ao instrutor e envio de notificações.',
        completed: n4Completed,
        active: true,
        locked: false,
      });

      if (localIniciarInstrucao) {
        // Node 5: Diligências do Instrutor e Arguido
        const n5Completed = !!localDiligenciasInstrutor || !!localDiligenciasArguido;
        list.push({
          key: 'diligencias',
          label: '5. Diligências de Instrução',
          desc: 'Inquirições, diligências sugeridas e trâmites de recurso.',
          completed: n5Completed,
          active: true,
          locked: false,
        });

        // Node 6: Conclusão da Instrução
        const n6Completed = !!localConclusaoIndicios && (localConclusaoIndicios === 'existem' || (localRelatorioFinal && localApresentacaoDL));
        list.push({
          key: 'conclusao',
          label: '6. Conclusão da Instrução',
          desc: 'Conclusão por existência ou ausência de indícios.',
          completed: n6Completed,
          active: true,
          locked: false,
        });

        const showDLNodes = (localConclusaoIndicios === 'nao_existem' && localApresentacaoDL) || (localConclusaoIndicios === 'existem' && localAcusaoApresentacaoDL);
        if (showDLNodes) {
          // Node 7: Análise de Inconsistências (Departamento Legal)
          const lastCycle = localDlCycles[localDlCycles.length - 1];
          const n7Completed = !!(lastCycle && lastCycle.inconsistencias);
          list.push({
            key: 'inconsistencias-dl',
            label: '7. Ciclos do Dep. Legal',
            desc: 'Verificação e sanação de inconsistências do processo.',
            completed: n7Completed,
            active: true,
            locked: false,
          });

          if (lastCycle && lastCycle.inconsistencias === 'nao_deteta') {
            // Node 8: Parecer e Decisão Final
            const n8Completed = !!(localFaseSeguinteParecer && localFaseSeguinteEnvioPres && localFaseSeguinteConvocacao && localConvocaoDecisao && localComunicacaoArguido);
            list.push({
              key: 'plenario-final',
              label: '8. Plenário e Decisão Final',
              desc: 'Emissão de pareceres e deliberação final do Plenário.',
              completed: n8Completed,
              active: true,
              locked: false,
            });
          }
        }
      }
    }

    return list;
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(`sec-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const renderTimelineLayout = () => {
    const nodes = getTimelineNodes();

    return (
      <div className="space-y-8">
        {/* SANDBOX CONTROLS: Modelos de Infração e Simulador */}
        <div className="bg-gradient-to-r from-indigo-50 to-slate-50 p-6 rounded-2xl border border-indigo-100 shadow-xs space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-indigo-600 text-white rounded-xl shadow-xs">
                <Sparkles size={18} />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-800 tracking-tight">Centro de Criação e Simulação Inteligente ⚡</h3>
                <p className="text-xs text-slate-500 font-semibold mt-0.5">
                  Estude e teste os caminhos regulamentares do CSMJ Moçambique autuando de imediato um modelo de caso ou simulando fases.
                </p>
              </div>
            </div>
            
            <div className="text-[10px] bg-white border border-slate-200 px-3 py-1.5 rounded-lg text-slate-500 font-mono font-bold shrink-0">
              MODO: SANDBOX INTERATIVO
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-4 border-t border-indigo-100/50">
            {/* Left section: Model templates list */}
            <div className="md:col-span-7 space-y-3">
              <span className="block text-[11px] font-extrabold text-indigo-700 uppercase tracking-widest flex items-center gap-1.5">
                💼 Autuar a partir de Modelo Real de Infração
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => applyTemplate('abandon')}
                  className="p-3.5 bg-white hover:bg-indigo-50/50 border border-slate-200 hover:border-indigo-300 text-left rounded-xl transition cursor-pointer flex flex-col justify-between h-34 group active:scale-[0.98]"
                >
                  <div>
                    <span className="block text-xs font-black text-slate-850 group-hover:text-indigo-900 transition leading-tight">Abandono de Cargo por Ausência</span>
                    <span className="block text-[10px] text-slate-500 font-medium mt-1.5 line-clamp-2">Disparado por participação espontânea de ausência consecutiva.</span>
                  </div>
                  <span className="text-[10px] text-indigo-600 font-bold group-hover:underline mt-2">Carregar Caso →</span>
                </button>

                <button
                  type="button"
                  onClick={() => applyTemplate('mediocre')}
                  className="p-3.5 bg-white hover:bg-indigo-50/50 border border-slate-200 hover:border-indigo-300 text-left rounded-xl transition cursor-pointer flex flex-col justify-between h-34 group active:scale-[0.98]"
                >
                  <div>
                    <span className="block text-xs font-black text-slate-855 group-hover:text-indigo-900 transition leading-tight">Classificação de "Medíocre"</span>
                    <span className="block text-[10px] text-slate-500 font-medium mt-1.5 line-clamp-2">Origem em nota desfavorável após inspeção judicial ordinária.</span>
                  </div>
                  <span className="text-[10px] text-indigo-600 font-bold group-hover:underline mt-2">Carregar Caso →</span>
                </button>

                <button
                  type="button"
                  onClick={() => applyTemplate('irregularidades')}
                  className="p-3.5 bg-white hover:bg-indigo-50/50 border border-slate-200 hover:border-indigo-300 text-left rounded-xl transition cursor-pointer flex flex-col justify-between h-34 group active:scale-[0.98]"
                >
                  <div>
                    <span className="block text-xs font-black text-slate-855 group-hover:text-indigo-900 transition leading-tight">Solturas Irregulares na Cadeia</span>
                    <span className="block text-[10px] text-slate-500 font-medium mt-1.5 line-clamp-2">Origem em queixas graves e averiguações do CSMJ.</span>
                  </div>
                  <span className="text-[10px] text-indigo-600 font-bold group-hover:underline mt-2">Carregar Caso →</span>
                </button>
              </div>
            </div>

            {/* Right section: Fast Simulation Controls */}
            <div className="md:col-span-5 space-y-3 md:border-l md:border-indigo-100/50 md:pl-6">
              <span className="block text-[11px] font-extrabold text-indigo-700 uppercase tracking-widest flex items-center gap-1.5">
                ⚡ Simulador de Avanço Rápido de Fase (Fast State)
              </span>
              <p className="text-[10px] text-slate-500 font-semibold leading-relaxed">
                Avance o estado do processo ativo para qualquer uma das etapas regulatórias abaixo para estudar em detalhe as decisões.
              </p>
              
              <div className="flex flex-wrap gap-2 pt-1">
                {[
                  { phase: 1, label: '1. Autuado (Início)' },
                  { phase: 2, label: '2. Instauração' },
                  { phase: 3, label: '3. Audiências' },
                  { phase: 4, label: '4. Relatório (Final)' },
                  { phase: 5, label: '5. Plenário (Decidido)' }
                ].map((item) => (
                  <button
                    key={item.phase}
                    type="button"
                    onClick={() => fastForwardToPhase(item.phase)}
                    className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-705 border border-slate-200 rounded-lg text-[10px] font-black cursor-pointer shadow-xs transition hover:text-indigo-650 hover:border-indigo-200 active:scale-95"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left column: Visual list of steps map (sticky) */}
        <div className="lg:col-span-4 bg-slate-50/70 p-5 rounded-2xl border border-slate-200 sticky top-4 max-h-[80vh] overflow-y-auto">
          <h3 className="text-sm font-black text-slate-800 uppercase tracking-widest mb-2 font-sans">Fluxo do Processo</h3>
          <p className="text-xs text-slate-500 mb-6 font-semibold">Clique num passo para ir direto à respetiva secção na timeline.</p>
          
          <div className="relative pl-6 space-y-6">
            {/* Connecting Vertical Line */}
            <div className="absolute left-[13px] top-[14px] bottom-[14px] w-0.5 bg-slate-200" />

            {nodes.map((node, idx) => {
              return (
                <div 
                  key={node.key}
                  onClick={() => !node.locked && scrollToSection(node.key)}
                  className={`relative group flex gap-3 cursor-pointer select-none transition-all ${node.locked ? 'opacity-40 cursor-not-allowed' : 'hover:opacity-100'}`}
                >
                  {/* Indicator Dot/Icon */}
                  <div className={`absolute -left-[23px] top-1 w-6 h-6 rounded-full flex items-center justify-center transition border ${
                    node.completed 
                      ? 'bg-emerald-500 border-emerald-500 text-white shadow-xs' 
                      : node.locked 
                      ? 'bg-slate-100 border-slate-200 text-slate-400' 
                      : 'bg-white border-indigo-500 text-indigo-600 ring-4 ring-indigo-50'
                  }`}>
                    {node.completed ? (
                      <Check size={12} className="stroke-[3]" />
                    ) : node.locked ? (
                      <Lock size={10} />
                    ) : (
                      <Clock size={10} className="animate-pulse" />
                    )}
                  </div>

                  <div>
                    <span className={`text-xs font-black block leading-none ${
                      node.completed 
                        ? 'text-emerald-755' 
                        : node.locked 
                        ? 'text-slate-400' 
                        : 'text-indigo-700'
                    }`}>
                      {node.label}
                    </span>
                    <span className="text-[10px] text-slate-500 font-medium block mt-1 line-clamp-2">
                      {node.desc}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right column: Interactive Cards Stream */}
        <div className="lg:col-span-8 space-y-8">
          <AnimatePresence>
            {/* CARD 1: Identificação */}
            <motion.div 
              id="sec-identificacao" 
              layout 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white p-6 rounded-2xl border-2 border-slate-200 shadow-xs space-y-5"
            >
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg"><Users size={18} /></span>
                <div>
                  <h4 className="text-sm font-black text-slate-900 uppercase tracking-widest">1. Autuação e Identificação do Arguido</h4>
                  <p className="text-[10px] text-slate-500">Registo de preâmbulo e indicação de instrutor do processo.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">
                    Número do Processo <span className="text-red-500">*</span>
                  </label>
                  <input 
                    type="text" 
                    placeholder="Ex: Proc. nº 12/2026/CSMJ"
                    value={numeroProcesso}
                    onChange={(e) => setNumeroProcesso(e.target.value)}
                    className="w-full p-3 border border-slate-205 rounded-xl focus:border-indigo-600 focus:outline-hidden transition font-black font-mono text-sm"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">
                    Data de Autuação <span className="text-red-500">*</span>
                  </label>
                  <input 
                    type="date" 
                    value={dataProcesso}
                    onChange={(e) => setDataProcesso(e.target.value)}
                    className="w-full p-3 border border-slate-205 rounded-xl focus:border-indigo-600 focus:outline-hidden transition font-semibold font-mono text-slate-700 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">
                    Qualidade do arguido <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={arguido.cargoArguido || ''}
                    onChange={(e) => {
                      const cargo = e.target.value as any;
                      setArguido({ nome: '', nuit: '', tribunal: arguido.tribunal || '', cargoArguido: cargo });
                    }}
                    className="w-full p-3 border border-slate-205 rounded-xl focus:border-indigo-600 focus:outline-hidden transition font-semibold bg-white cursor-pointer text-slate-800 text-sm"
                  >
                    <option value="">-- Seleccione a qualidade de arguido --</option>
                    <option value="juiz">Juiz</option>
                    <option value="oficial">Oficial de Justiça</option>
                    <option value="assistente">Assistente de Oficial de Justiça</option>
                  </select>
                </div>

                {arguido.cargoArguido ? (
                  <div className="space-y-3 col-span-1 md:col-span-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest">
                        Nome do arguido <span className="text-red-500">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowQuickAddArguido(!showQuickAddArguido)}
                        className="text-[10px] font-black text-indigo-600 hover:text-indigo-850 transition cursor-pointer"
                      >
                        {showQuickAddArguido ? '← Seleccionar Registado' : '+ Criar Novo Rápido'}
                      </button>
                    </div>

                    {!showQuickAddArguido ? (
                      <ActorSelect
                        label="Nome do arguido"
                        placeholder={`-- Selecione o ${
                          arguido.cargoArguido === 'juiz' ? 'Juiz' : 
                          arguido.cargoArguido === 'oficial' ? 'Oficial de Justiça' : 
                          'Assistente de Oficial de Justiça'
                        } --`}
                        options={allJuizes.filter(j => {
                          if (arguido.cargoArguido === 'juiz') return !j.cargo || j.cargo === 'juiz';
                          return j.cargo === arguido.cargoArguido;
                        })}
                        valueId={allJuizes.find(j => j.nome === arguido.nome)?.id}
                        onChange={(id, name) => {
                          if (id) {
                            const found = allJuizes.find(j => j.id === id);
                            setArguido({
                              nome: name,
                              nuit: found?.nuit || '',
                              tribunal: found?.moradas?.[0]?.endereco || arguido.tribunal || '',
                              cargoArguido: arguido.cargoArguido
                            });
                          } else {
                            setArguido({
                              nome: '',
                              nuit: '',
                              tribunal: arguido.tribunal,
                              cargoArguido: arguido.cargoArguido
                            });
                          }
                        }}
                        emptyMessage={`Nenhum ${
                          arguido.cargoArguido === 'juiz' ? 'Juiz' : 
                          arguido.cargoArguido === 'oficial' ? 'Oficial de Justiça' : 
                          'Assistente de Oficial de Justiça'
                        } cadastrado.`}
                      />
                    ) : (
                      <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-2">
                        <p className="text-[10px] font-bold text-slate-400">Novo {arguido.cargoArguido === 'juiz' ? 'Juiz' : arguido.cargoArguido === 'oficial' ? 'Oficial de Justiça' : 'Assistente de Oficial de Justiça'}:</p>
                        <div className="space-y-2">
                          <input
                            type="text"
                            placeholder="Nome Completo"
                            value={newArguidoNome}
                            onChange={(e) => setNewArguidoNome(e.target.value)}
                            className="w-full p-2 border border-slate-200 rounded text-xs font-semibold focus:outline-hidden focus:border-indigo-600 bg-white"
                          />
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              placeholder="NUIT (Opcional)"
                              value={newArguidoNuit}
                              onChange={(e) => setNewArguidoNuit(e.target.value)}
                              className="p-2 border border-slate-200 rounded text-xs font-mono focus:outline-hidden bg-white"
                            />
                            <input
                              type="text"
                              placeholder="Tribunal / Sector (Opcional)"
                              value={newArguidoTribunal}
                              onChange={(e) => setNewArguidoTribunal(e.target.value)}
                              className="p-2 border border-slate-200 rounded text-xs font-semibold focus:outline-hidden bg-white"
                            />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!newArguidoNome.trim()) {
                              alert('O nome é obrigatório.');
                              return;
                            }
                            try {
                              const newId = await db.juizes.add({
                                nome: newArguidoNome.trim(),
                                nuit: newArguidoNuit.trim() || undefined,
                                cargo: arguido.cargoArguido,
                                moradas: newArguidoTribunal.trim() ? [{ endereco: newArguidoTribunal.trim(), isNotification: false }] : []
                              });
                              const updatedList = await db.juizes.toArray();
                              setAllJuizes(updatedList);
                              setArguido({
                                nome: newArguidoNome.trim(),
                                nuit: newArguidoNuit.trim(),
                                tribunal: newArguidoTribunal.trim() || arguido.tribunal || '',
                                cargoArguido: arguido.cargoArguido
                              });
                              setNewArguidoNome('');
                              setNewArguidoNuit('');
                              setNewArguidoTribunal('');
                              setShowQuickAddArguido(false);
                            } catch (err) {
                              console.error(err);
                            }
                          }}
                          className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded transition cursor-pointer"
                        >
                          Confirmar Registo e Escolha
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-4 bg-amber-50/60 border border-amber-100 rounded-xl text-amber-800 text-[11px] font-bold col-span-1 md:col-span-2">
                    ⚠️ Por favor, seleccione primeiro a qualidade de arguido para ver os nomes correspondentes ou criar um novo registo.
                  </div>
                )}

                {arguido.nome && (
                  <>
                    <div>
                      <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">
                        NUIT (Ficha Administrativa)
                      </label>
                      <input 
                        type="text" 
                        readOnly
                        placeholder="Não definido"
                        value={arguido.nuit}
                        className="w-full p-3 border border-slate-105 bg-slate-50 text-slate-500 rounded-xl focus:outline-hidden transition font-mono text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">
                        Tribunal / Secção Delegada
                      </label>
                      <input 
                        type="text" 
                        placeholder="Ex: Tribunal Judicial da Província de Maputo"
                        value={arguido.tribunal || ''}
                        onChange={(e) => setArguido({ ...arguido, tribunal: e.target.value })}
                        className="w-full p-3 border border-slate-205 rounded-xl focus:border-indigo-600 focus:outline-hidden transition text-sm bg-white font-semibold"
                      />
                    </div>
                  </>
                )}
              </div>

              {/* Instrutor do Processo inside Card 1 */}
              <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest">
                    Instrutor do Processo <span className="text-red-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setQuickAddMode(!quickAddMode)}
                    className="text-[10px] font-black text-indigo-755 hover:text-indigo-850 transition cursor-pointer"
                  >
                    {quickAddMode ? '← Usar Registado' : '+ Registar Novo Rápido'}
                  </button>
                </div>

                {!quickAddMode ? (
                  <div>
                    <select
                      value={instrutorId || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val) {
                          const selectedId = Number(val);
                          setInstrutorId(selectedId);
                          const found = allInstrutores.find(i => i.id === selectedId);
                          setInstrutorNome(found ? found.nome : '');
                        } else {
                          setInstrutorId(undefined);
                          setInstrutorNome('');
                        }
                      }}
                      className="w-full p-3 border border-slate-200 rounded-xl focus:indigo-650 focus:outline-hidden transition font-semibold bg-white text-slate-800 text-sm"
                    >
                      <option value="">-- Selecione o Instrutor do Processo --</option>
                      {allInstrutores.map((inst) => (
                        <option key={inst.id} value={inst.id}>
                          {inst.nome} {inst.nuit ? `(NUIT: ${inst.nuit})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="bg-white p-3 rounded-lg border border-slate-150 space-y-2">
                    <p className="text-[10px] font-bold text-slate-400">Novo Instrutor:</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Nome Completo"
                        value={quickNome}
                        onChange={(e) => setQuickNome(e.target.value)}
                        className="p-2 border border-slate-200 rounded text-xs font-semibold focus:outline-hidden focus:border-indigo-600"
                      />
                      <input
                        type="text"
                        placeholder="NUIT (Opcional)"
                        value={quickNuit}
                        onChange={(e) => setQuickNuit(e.target.value)}
                        className="p-2 border border-slate-200 rounded text-xs font-mono focus:outline-hidden"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!quickNome.trim()) {
                          alert('O nome do instrutor é obrigatório.');
                          return;
                        }
                        try {
                          const newInstId = await db.instrutores.add({
                            nome: quickNome.trim(),
                            nuit: quickNuit.trim() || undefined
                          });
                          const updatedList = await db.instrutores.toArray();
                          setAllInstrutores(updatedList);
                          setInstrutorId(newInstId);
                          setInstrutorNome(quickNome.trim());
                          setQuickNome('');
                          setQuickNuit('');
                          setQuickAddMode(false);
                        } catch (err) {
                          console.error(err);
                        }
                      }}
                      className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded transition"
                    >
                      Confirmar Registo e Escolha
                    </button>
                  </div>
                )}
              </div>

              {existingUser && (
                <div 
                  onClick={useExisting} 
                  className="bg-indigo-50/50 p-4 rounded-xl border border-indigo-150 cursor-pointer hover:bg-indigo-100/70 transition flex items-start gap-3"
                >
                  <Sparkles className="text-indigo-600 shrink-0 mt-0.5" size={16} />
                  <div>
                    <p className="text-xs font-black text-indigo-950">Arguido com este NUIT/Nome já registado</p>
                    <p className="text-[10px] text-indigo-750 mt-0.5">Clique aqui para autocompletar dados do ({existingUser.nome}).</p>
                  </div>
                </div>
              )}

              {/* Attachments for step 1 */}
              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1 px-1">
                  Nota de culpa / Doc Iniciais
                </label>
                <div className="border-2 border-dashed border-slate-200 rounded-xl p-3 text-center hover:border-indigo-400 transition relative">
                  <input 
                    type="file" 
                    multiple 
                    onChange={(e) => handleFileAttach('step1', e.target.files)}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                  <Paperclip className="mx-auto text-slate-400 mb-1" size={16} />
                  <span className="text-xs font-black text-indigo-600 block">Anexar Ficheiros</span>
                </div>
                {renderFileList('step1')}
              </div>
            </motion.div>

            {/* CARD 2: Via de Conhecimento */}
            {numeroProcesso && (
              <motion.div 
                id="sec-conhecimento" 
                layout 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white p-6 rounded-2xl border-2 border-slate-200 shadow-xs space-y-4"
              >
                <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                  <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg"><Building size={18} /></span>
                  <div>
                    <h4 className="text-sm font-black text-slate-900 uppercase tracking-widest">2. Via de Conhecimento dos Factos</h4>
                    <p className="text-[10px] text-slate-500">De que forma o Plenário ou CSMJ tomou conhecimento.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Via de Conhecimento</label>
                    <select 
                      value={facto.tipo}
                      onChange={(e) => setFacto({ tipo: e.target.value, detalhe: '' })} 
                      className="w-full p-3 border border-slate-200 rounded-xl focus:border-indigo-600 focus:outline-hidden bg-white font-semibold text-slate-700 text-sm"
                    >
                      <option value="">Selecione a via...</option>
                      <option value="Inspeção judicial">Inspeção judicial</option>
                      <option value="Conhecimento direto do CSMJ">Conhecimento direto do CSMJ</option>
                      <option value="Participação espontânea">Participação espontânea</option>
                    </select>
                  </div>

                  {facto.tipo === 'Inspeção judicial' && (
                    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
                      <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Detalhes da Inspeção</label>
                      <select 
                        value={facto.detalhe}
                        onChange={(e) => setFacto({ ...facto, detalhe: e.target.value })} 
                        className="w-full p-3 border border-slate-200 rounded-xl focus:border-indigo-600 focus:outline-hidden bg-white font-semibold text-slate-700 text-sm"
                      >
                        <option value="">Selecione detalhe...</option>
                        <option value="Classificação final de medíocre">Classificação final de medíocre (Abre processo directo)</option>
                        <option value="Inspetor judicial deteta ou lhe é comunicado">Inspetor judicial deteta ou lhe é comunicado (Múltiplas fases)</option>
                      </select>
                    </motion.div>
                  )}

                  {facto.tipo === 'Participação espontânea' && (
                    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
                      <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Detalhe da participação</label>
                      <select 
                        value={facto.detalhe}
                        onChange={(e) => setFacto({ ...facto, detalhe: e.target.value })} 
                        className="w-full p-3 border border-slate-200 rounded-xl focus:border-indigo-600 focus:outline-hidden bg-white font-semibold text-slate-705 text-sm"
                      >
                        <option value="">Selecione detalhe...</option>
                        <option value="No CSMJ">No CSMJ</option>
                        <option value="Em outra entidade">Em outra entidade</option>
                      </select>
                    </motion.div>
                  )}
                </div>

                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Auto de Conhecimento / Detalhes (Opcional)</label>
                  <div className="border-2 border-dashed border-slate-200 rounded-xl p-3 text-center hover:border-indigo-400 transition relative">
                    <input 
                      type="file" 
                      multiple 
                      onChange={(e) => handleFileAttach('step2', e.target.files)}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                    <Paperclip className="mx-auto text-slate-400 mb-1" size={16} />
                    <span className="text-xs font-black text-indigo-600 block">Anexar Documento</span>
                  </div>
                  {renderFileList('step2')}
                </div>
              </motion.div>
            )}

            {/* CARD 3: Decisão de Instauração */}
            {facto.tipo && (facto.tipo === 'Conhecimento direto do CSMJ' || facto.detalhe) && (
              <motion.div 
                id="sec-decisao" 
                layout 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white p-6 rounded-2xl border-2 border-slate-200 shadow-xs space-y-4"
              >
                <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                  <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg"><Scale size={18} /></span>
                  <div>
                    <h4 className="text-sm font-black text-slate-900 uppercase tracking-widest">3. Avaliação e Decisão de Instauração</h4>
                    <p className="text-[10px] text-slate-500">Deliberação plenária sobre a instauração do Inquérito/Processo Disciplinar.</p>
                  </div>
                </div>

                {isMediocreFlow ? (
                  renderMediocreFlow()
                ) : facto.tipo === 'Inspeção judicial' && facto.detalhe === 'Inspetor judicial deteta ou lhe é comunicado' ? (
                  renderInspecaoFlow()
                ) : facto.tipo === 'Conhecimento direto do CSMJ' ? (
                  renderCsmjFlow()
                ) : facto.tipo === 'Participação espontânea' ? (
                  renderParticipacaoFlow()
                ) : (
                  <div className="space-y-3">
                    <label className="block text-xs font-black text-slate-900">Decisão do Plenário / Presidente:</label>
                    <div className="flex gap-4">
                      <button 
                        type="button" 
                        onClick={() => { setDecisao('sim'); setArquivado(false); }}
                        className={`flex-1 py-3 text-xs font-black rounded-xl border transition ${
                          decisao === 'sim' ? 'bg-indigo-700 text-white border-indigo-700' : 'bg-slate-50 text-slate-700'
                        }`}
                      >
                        Sim (Instaurar)
                      </button>
                      <button 
                        type="button" 
                        onClick={() => { setDecisao('nao'); setArquivado(true); }}
                        className={`flex-1 py-3 text-xs font-black rounded-xl border transition ${
                          decisao === 'nao' ? 'bg-red-600 text-white border-red-600' : 'bg-slate-50 text-slate-700'
                        }`}
                      >
                        Não (Arquivar)
                      </button>
                    </div>
                  </div>
                )}
              </motion.div>
            )}

            {/* CASE: Processo Arquivado */}
            {arquivado && (
              <motion.div 
                layout 
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="bg-red-50 p-6 rounded-2xl border border-red-200 text-center space-y-2"
              >
                <AlertCircle className="mx-auto text-red-500" size={32} />
                <h4 className="text-sm font-black text-slate-800 uppercase tracking-wider">Processo Arquivado</h4>
                <p className="text-xs text-slate-650 max-w-sm mx-auto">Com base na deliberação, este processo foi arquivado, não detetando indícios suficientes ou justificação legal.</p>
                <button 
                  type="button" 
                  onClick={() => handleSaveProgress(true)}
                  className="mt-2 px-5 py-2 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-xs transition"
                >
                  Confirmar Arquivamento e Sair
                </button>
              </motion.div>
            )}

            {/* CARD 4: Instrução Pré-Fase (Checklist) */}
            {((decisao === 'sim' || decisao === 'instrucao') || decisaoInspecao === 'sim') && !isMediocreFlow && !arquivado && (
              <motion.div 
                id="sec-instrucao-pre" 
                layout 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white p-6 rounded-2xl border-2 border-slate-200 shadow-xs space-y-4"
              >
                <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                  <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg"><CheckCircle2 size={18} /></span>
                  <div>
                    <h4 className="text-sm font-black text-slate-900 uppercase tracking-widest">4. Atos de Instrução Pré-Fase</h4>
                    <p className="text-[10px] text-slate-500">Requisitos legais administrativos para constituir o processo ao instrutor.</p>
                  </div>
                </div>

                <div className="space-y-3">
                  {[
                    { label: 'Remetido para Departamento Legal para autuação', key: 'i1' },
                    { label: 'Enviado para instrutor', key: 'i2' },
                    { label: 'Instrutor comunica ao CSMJ e ao arguido que recebeu o processo', key: 'i3' },
                  ].map((phase) => {
                    const checked = instrucaoFases[phase.key as keyof typeof instrucaoFases] || false;
                    return (
                      <div key={phase.key} className="p-3 bg-slate-50 rounded-xl border border-slate-205 space-y-2.5">
                        <label className="flex items-start gap-2.5 cursor-pointer select-none">
                          <input 
                            type="checkbox"
                            className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-600 cursor-pointer shrink-0 mt-0.5"
                            checked={checked}
                            onChange={() => {
                              handleCheckboxToggle(phase.key, checked, (next) => {
                                setInstrucaoFases(prev => ({ ...prev, [phase.key]: next }));
                              });
                            }}
                          />
                          <span className="text-xs font-bold text-slate-800">{phase.label}</span>
                        </label>

                        {checked && (
                          <div className="pl-7 flex items-center gap-2">
                            <label className="text-[10px] font-bold text-indigo-600 border border-indigo-200 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 cursor-pointer flex items-center gap-1.5 transition">
                              <Paperclip size={11} />
                              <span>Comprovativo / Memorando</span>
                              <input 
                                type="file" 
                                multiple 
                                onChange={(e) => handleFileAttach(phase.key, e.target.files)}
                                className="hidden" 
                              />
                            </label>
                            <span className="text-[9px] text-slate-400">({anexos[phase.key]?.length || 0} ficheiros)</span>
                          </div>
                        )}
                        {renderDateAndFileList(phase.key, checked)}
                      </div>
                    );
                  })}
                </div>

                {instrucaoFases.i1 && instrucaoFases.i2 && instrucaoFases.i3 && (
                  <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="mt-4 p-4 bg-green-50 rounded-xl border border-green-200 text-center">
                    {!iniciarInstrucao ? (
                      <>
                        <p className="text-xs font-black text-slate-850">Pronto para Conduzir?</p>
                        <p className="text-[10px] text-slate-500 font-semibold mt-0.5">Todos os requisitos administrativos foram validados com sucesso.</p>
                        <button 
                          type="button" 
                          onClick={() => setIniciarInstrucao(true)} 
                          className="mt-3 px-6 py-2 bg-indigo-700 text-white rounded-lg font-black text-xs hover:bg-indigo-800 shadow-xs transition cursor-pointer"
                        >
                          Iniciar Tramitação Oficial
                        </button>
                      </>
                    ) : (
                      <div className="py-2 flex items-center justify-center gap-2.5 text-green-800 text-xs font-bold">
                        <Check size={18} className="stroke-[3]" />
                        <span>Fase de Instrução Iniciada Oficialmente</span>
                      </div>
                    )}
                  </motion.div>
                )}
              </motion.div>
            )}

            {/* CARD 5: Diligências (Only active inside instruction) */}
            {iniciarInstrucao && !arquivado && (
              <motion.div 
                id="sec-diligencias" 
                layout 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white p-6 rounded-2xl border-2 border-slate-200 shadow-xs space-y-4"
              >
                <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                  <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg"><FileText size={18} /></span>
                  <div>
                    <h4 className="text-sm font-black text-slate-900 uppercase tracking-widest">5. Diligências de Instrução</h4>
                    <p className="text-[10px] text-slate-500">Registo de testemunhas, acusações e trâmites de recurso contraditório.</p>
                  </div>
                </div>

                <div className="space-y-4">
                  {/* Diligências do Instrutor */}
                  <div className="p-3 bg-slate-50 border border-slate-205 rounded-xl space-y-2">
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input 
                        type="checkbox" 
                        checked={diligenciasInstrutor} 
                        onChange={() => {
                          handleCheckboxToggle('dil_instrutor', diligenciasInstrutor, setDiligenciasInstrutor);
                        }} 
                        className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-600 cursor-pointer shadow-xs"
                      />
                      <div>
                        <span className="text-xs font-black text-slate-800 block">Diligências de iniciativa do instrutor</span>
                        <span className="text-[10px] text-slate-450 block mt-0.5">Inquéritos, vistorias ou requisições oficiais.</span>
                      </div>
                    </label>
                    {diligenciasInstrutor && (
                      <div className="pl-7 flex items-center gap-2">
                        <label className="text-[10px] font-bold text-indigo-600 border border-indigo-200 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 cursor-pointer flex items-center gap-1">
                          <Paperclip size={10} />
                          <span>Anexar Relatório</span>
                          <input 
                            type="file" 
                            multiple 
                            onChange={(e) => handleFileAttach('dil_instrutor', e.target.files)}
                            className="hidden" 
                        />
                        </label>
                        <span className="text-[10px] text-slate-400">({anexos['dil_instrutor']?.length || 0} ficheiros)</span>
                      </div>
                    )}
                    {renderDateAndFileList('dil_instrutor', diligenciasInstrutor)}
                  </div>

                  {/* Diligências do Arguido */}
                  <div className="p-3 bg-slate-50 border border-slate-205 rounded-xl space-y-3">
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input 
                        type="checkbox" 
                        checked={diligenciasArguido} 
                        onChange={() => {
                          handleCheckboxToggle('dil_arguido', diligenciasArguido, setDiligenciasArguido);
                        }} 
                        className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-600 cursor-pointer shadow-xs"
                      />
                      <div>
                        <span className="text-xs font-black text-slate-800 block">Diligências sugeridas pelo arguido (Defesa)</span>
                        <span className="text-[10px] text-slate-450 block mt-0.5">Testemunhas e providências requeridas pelo arguido.</span>
                      </div>
                    </label>
                    {renderDateAndFileList('dil_arguido', diligenciasArguido)}

                    {diligenciasArguido && (
                      <div className="pl-7 border-l-2 border-slate-200 pl-4 space-y-3 pt-2">
                        <label className="block text-[10px] font-bold text-indigo-700 uppercase">Pronúncia do Instrutor:</label>
                        <div className="flex gap-4">
                          <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                            <input 
                              type="checkbox" 
                              checked={diligenciasAceites} 
                              onChange={() => {
                                handleCheckboxToggle('dil_aceites', diligenciasAceites, (next) => {
                                  setDiligenciasAceites(next);
                                  if (next) setDiligenciasNaoAceites(false);
                                });
                              }} 
                              className="accent-indigo-600 w-4.5 h-4.5 cursor-pointer"
                            />
                            <span>Aceites pelo instrutor</span>
                          </label>

                          <label className="flex items-center gap-1.5 text-xs text-slate-705 cursor-pointer">
                            <input 
                              type="checkbox" 
                              checked={diligenciasNaoAceites} 
                              onChange={() => {
                                handleCheckboxToggle('dil_nao_aceites', diligenciasNaoAceites, (next) => {
                                  setDiligenciasNaoAceites(next);
                                  if (next) setDiligenciasAceites(false);
                                });
                              }} 
                              className="accent-indigo-600 w-4.5 h-4.5 cursor-pointer"
                            />
                            <span>Não aceites pelo instrutor</span>
                          </label>
                        </div>

                        {diligenciasAceites && (
                          <div className="p-2 bg-white rounded border border-slate-100 flex items-center gap-2">
                            <label className="text-[10px] font-bold text-indigo-600 border px-2 py-1 bg-slate-50 rounded cursor-pointer">
                              Anexar Prova colhida
                              <input type="file" multiple onChange={(e) => handleFileAttach('dil_aceites', e.target.files)} className="hidden" />
                            </label>
                            {renderDateAndFileList('dil_aceites', diligenciasAceites)}
                          </div>
                        )}
                        {diligenciasNaoAceites && renderDateAndFileList('dil_nao_aceites', diligenciasNaoAceites)}

                        {/* Recurso do Arguido se não aceites */}
                        {diligenciasNaoAceites && (
                          <motion.div initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} className="p-3 bg-white rounded-lg border border-red-200/50 space-y-3">
                            <p className="text-[10px] font-black text-red-700 uppercase tracking-wide">Recurso do Arguido das diligências indeferidas:</p>
                            <div className="flex gap-4">
                              <button 
                                type="button" 
                                onClick={() => setDecisionWithDate('recursoArguidoChoice', 'recorreu', setRecursoArguidoChoice)}
                                className={`flex-1 py-1 px-3 text-xs font-bold rounded-md border transition ${
                                  recursoArguidoChoice === 'recorreu' ? 'bg-indigo-700 text-white' : 'bg-slate-50 text-slate-600'
                                }`}
                              >
                                Recorreu ao CSMJ
                              </button>
                              <button 
                                type="button" 
                                onClick={() => setDecisionWithDate('recursoArguidoChoice', 'nao_recorreu', setRecursoArguidoChoice)}
                                className={`flex-1 py-1 px-3 text-xs font-bold rounded-md border transition ${
                                  recursoArguidoChoice === 'nao_recorreu' ? 'bg-slate-300 text-slate-800' : 'bg-slate-50 text-slate-600'
                                }`}
                              >
                                Não Recorreu
                              </button>
                            </div>
                            {recursoArguidoChoice === 'recorreu' && renderDateAndFileList('recursoArguidoChoice', true)}
                            {recursoArguidoChoice === 'nao_recorreu' && renderDateField('recursoArguidoChoice')}

                            {recursoArguidoChoice === 'recorreu' && (
                              <div className="space-y-3 pt-2 border-t border-slate-100">
                                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                                  <input 
                                    type="checkbox" 
                                    checked={recursoDecisaoInstrutor} 
                                    onChange={() => handleCheckboxToggle('recursoDecisaoInstrutor', recursoDecisaoInstrutor, setRecursoDecisaoInstrutor)}
                                    className="w-4 h-4 accent-indigo-600"
                                  />
                                  <span>Registado o recurso formal e anexado</span>
                                </label>
                                {renderDateAndFileList('recurso_argu_instrutor', recursoDecisaoInstrutor)}

                                <p className="text-[10px] font-bold text-slate-500 uppercase mt-2">Decisão de Plenário do CSMJ sobre o recurso:</p>
                                <div className="flex gap-4">
                                  <button 
                                    type="button" 
                                    onClick={() => setDecisionWithDate('decisaoRecurso', 'procedente', setDecisaoRecurso)}
                                    className={`flex-1 py-1.5 text-xs font-bold rounded border transition ${
                                      decisaoRecurso === 'procedente' ? 'bg-emerald-600 text-white' : 'bg-slate-50 text-slate-600'
                                    }`}
                                  >
                                    Procedente (Realiza diligências)
                                  </button>
                                  <button 
                                    type="button" 
                                    onClick={() => setDecisionWithDate('decisaoRecurso', 'improcedente', setDecisaoRecurso)}
                                    className={`flex-1 py-1.5 text-xs font-bold rounded border transition ${
                                      decisaoRecurso === 'improcedente' ? 'bg-rose-600 text-white' : 'bg-slate-50 text-slate-600'
                                    }`}
                                  >
                                    Improcedente (Diligências ficam recusadas)
                                  </button>
                                </div>
                                {decisaoRecurso && renderDateAndFileList('decisaoRecurso', !!decisaoRecurso)}

                                {decisaoRecurso === 'procedente' && (
                                  <div className="p-3 bg-emerald-50 rounded border border-emerald-200 text-xs space-y-2 mt-2">
                                    <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
                                      <input 
                                        type="checkbox" 
                                        checked={diligenciasDeterminadasRecurso} 
                                        onChange={() => handleCheckboxToggle('diligenciasDeterminadasRecurso', diligenciasDeterminadasRecurso, setDiligenciasDeterminadasRecurso)}
                                        className="w-4.5 h-4.5 accent-emerald-600"
                                      />
                                      <span>Diligências determinadas pelo recurso foram executadas</span>
                                    </label>
                                    {renderDateAndFileList('dil_prov_recurso', diligenciasDeterminadasRecurso)}
                                  </div>
                                )}
                              </div>
                            )}
                          </motion.div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {/* CARD 6: Conclusão da Instrução */}
            {iniciarInstrucao && !arquivado && (
              <motion.div 
                id="sec-conclusao" 
                layout 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white p-6 rounded-2xl border-2 border-slate-200 shadow-xs space-y-4"
              >
                <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                  <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg"><Info size={18} /></span>
                  <div>
                    <h4 className="text-sm font-black text-slate-900 uppercase tracking-widest">6. Conclusão da Instrução</h4>
                    <p className="text-[10px] text-slate-500">Conclusão dos factos imputados pelo instrutor.</p>
                  </div>
                </div>

                <div className="space-y-4">
                  <label className="block text-xs font-black text-slate-800">Após análise, existem indícios suficientes de culpa?</label>
                  <div className="flex gap-4">
                    <button 
                      type="button" 
                      onClick={() => setDecisionWithDate('conclusaoIndicios', 'existem', setConclusaoIndicios)}
                      className={`flex-1 py-3 text-xs font-black rounded-xl border transition ${
                        conclusaoIndicios === 'existem' ? 'bg-indigo-700 text-white border-indigo-700' : 'bg-slate-50 text-slate-705'
                      }`}
                    >
                      👍 Existem Indícios
                    </button>
                    <button 
                      type="button" 
                      onClick={() => setDecisionWithDate('conclusaoIndicios', 'nao_existem', setConclusaoIndicios)}
                      className={`flex-1 py-3 text-xs font-black rounded-xl border transition ${
                        conclusaoIndicios === 'nao_existem' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-slate-50 text-slate-705'
                      }`}
                    >
                      👎 Não Existem Indícios
                    </button>
                  </div>
                  {conclusaoIndicios && renderDateField('conclusaoIndicios')}

                  {conclusaoIndicios === 'existem' && (
                    <div className="space-y-4 pt-3 border-t border-slate-100">
                      <p className="text-xs font-bold text-slate-400 uppercase">Trâmites de Acusação e Instrução Corrente:</p>
                      
                      {/* Checkbox 1: Elaboração de acusação – 10 dias */}
                      <div className="p-3 bg-slate-50 rounded-xl border border-slate-205 space-y-2">
                        <label className="flex items-start gap-2.5 cursor-pointer">
                          <input 
                            type="checkbox" 
                            checked={acusaoElaboracao} 
                            onChange={() => handleCheckboxToggle('acusao_elaboracao', acusaoElaboracao, setAcusaoElaboracao)} 
                            className="w-4.5 h-4.5 accent-indigo-600 cursor-pointer"
                          />
                          <div>
                            <span className="text-xs font-bold text-slate-800 block">Elaboração de Acusação – 10 dias</span>
                            <span className="text-[10px] text-slate-450 block mt-0.5">O instrutor elabora a acusação formal contra o arguido detalhando as infrações imputadas.</span>
                          </div>
                        </label>
                        {renderDateAndFileList('acusao_elaboracao', acusaoElaboracao)}
                      </div>

                      {/* Checkbox 2: Acusação enviada ao arguido */}
                      <div className="p-3 bg-slate-50 rounded-xl border border-slate-205 space-y-2">
                        <label className="flex items-start gap-2.5 cursor-pointer">
                          <input 
                            type="checkbox" 
                            checked={acusaoEnviada} 
                            onChange={() => handleCheckboxToggle('acusao_enviada', acusaoEnviada, setAcusaoEnviada)} 
                            className="w-4.5 h-4.5 accent-indigo-600 cursor-pointer"
                          />
                          <div>
                            <span className="text-xs font-bold text-slate-800 block">Acusação enviada ao arguido</span>
                            <span className="text-[10px] text-slate-450 block mt-0.5">Notificação oficial do arguido com a remessa da respetiva nota de acusação.</span>
                          </div>
                        </label>
                        {renderDateAndFileList('acusao_enviada', acusaoEnviada)}
                      </div>

                      {/* Checkbox 3: Arguido pode constituir defesa ou o CSMJ pode constituir um em caso de impedimento */}
                      <div className="p-3 bg-slate-50 rounded-xl border border-slate-205 space-y-2">
                        <label className="flex items-start gap-2.5 cursor-pointer">
                          <input 
                            type="checkbox" 
                            checked={acusaoConstituirDefesa} 
                            onChange={() => handleCheckboxToggle('acusao_conser', acusaoConstituirDefesa, setAcusaoConstituirDefesa)} 
                            className="w-4.5 h-4.5 accent-indigo-600 cursor-pointer"
                          />
                          <div>
                            <span className="text-xs font-bold text-slate-800 block">Nomeação / Constituição de Defesa (Defensor)</span>
                            <span className="text-[10px] text-slate-450 block mt-0.5">O arguido constitui advogado/defensor ou o CSMJ nomeia um em caso de impedimento ou revelia.</span>
                          </div>
                        </label>
                        {renderDateAndFileList('acusao_conser', acusaoConstituirDefesa)}
                      </div>

                      {/* Checkbox 4: Apresentação de defesa ao instrutor – 20 dias (oral ou escrita) */}
                      <div className="p-3 bg-slate-50 rounded-xl border border-slate-205 space-y-2">
                        <label className="flex items-start gap-2.5 cursor-pointer">
                          <input 
                            type="checkbox" 
                            checked={acusaoApresentacaoDefesa} 
                            onChange={() => handleCheckboxToggle('acusao_defesa_doc', acusaoApresentacaoDefesa, setAcusaoApresentacaoDefesa)} 
                            className="w-4.5 h-4.5 accent-indigo-600 cursor-pointer"
                          />
                          <div>
                            <span className="text-xs font-bold text-slate-800 block">Apresentação de Defesa ao Instrutor – 20 dias</span>
                            <span className="text-[10px] text-slate-450 block mt-0.5">Submissão da contestação escrita ou registo de audição oral contraditória da defesa.</span>
                          </div>
                        </label>
                        {renderDateAndFileList('acusao_defesa_doc', acusaoApresentacaoDefesa)}
                      </div>

                      {/* Checkbox 5: Instrutor elabora relatório final que é remetido ao CSMJ – 15 dias */}
                      <div className="p-3 bg-slate-50 rounded-xl border border-slate-205 space-y-2">
                        <label className="flex items-start gap-2.5 cursor-pointer">
                          <input 
                            type="checkbox" 
                            checked={acusaoRelatorioFinal} 
                            onChange={() => handleCheckboxToggle('acusao_relatorio_final_doc', acusaoRelatorioFinal, setAcusaoRelatorioFinal)} 
                            className="w-4.5 h-4.5 accent-indigo-600 cursor-pointer"
                          />
                          <div>
                            <span className="text-xs font-bold text-slate-800 block">Relatório Final do Instrutor – 15 dias</span>
                            <span className="text-[10px] text-slate-450 block mt-0.5">O instrutor elabora o relatório final propondo a sanção regulamentar e remete ao CSMJ.</span>
                          </div>
                        </label>
                        {renderDateAndFileList('acusao_relatorio_final_doc', acusaoRelatorioFinal)}
                      </div>

                      {/* Checkbox 6: Apresentação do relatório ao Departamento Legal */}
                      <div className="p-3 bg-slate-50 rounded-xl border border-slate-205 space-y-2">
                        <label className="flex items-start gap-2.5 cursor-pointer">
                          <input 
                            type="checkbox" 
                            checked={acusaoApresentacaoDL} 
                            onChange={() => handleCheckboxToggle('acusao_apresentacao_dl_doc', acusaoApresentacaoDL, setAcusaoApresentacaoDL)} 
                            className="w-4.5 h-4.5 accent-indigo-600 cursor-pointer"
                          />
                          <div>
                            <span className="text-xs font-bold text-slate-800 block">Apresentação do Relatório ao Departamento Legal</span>
                            <span className="text-[10px] text-slate-450 block mt-0.5">Envio do processo completo para parecer jurídico e análise do Departamento Legal.</span>
                          </div>
                        </label>
                        {renderDateAndFileList('acusao_apresentacao_dl_doc', acusaoApresentacaoDL)}
                      </div>
                    </div>
                  )}

                  {conclusaoIndicios === 'nao_existem' && (
                    <div className="space-y-4 pt-3 border-t border-slate-100">
                      <p className="text-xs font-bold text-slate-400 uppercase">Trâmites de Arquivamento da Instrução:</p>
                      
                      {/* Checkbox Relatorio */}
                      <div className="p-3 bg-slate-50 rounded-xl border border-slate-205 space-y-2">
                        <label className="flex items-start gap-2.5 cursor-pointer">
                          <input 
                            type="checkbox" 
                            checked={relatorioFinal} 
                            onChange={() => handleCheckboxToggle('relatorio_final', relatorioFinal, setRelatorioFinal)} 
                            className="w-4.5 h-4.5 accent-indigo-600 cursor-pointer"
                          />
                          <div>
                            <span className="text-xs font-bold text-slate-800 block">Elaboração do Relatório Final – 10 dias</span>
                            <span className="text-[10px] text-slate-450 block mt-0.5">Elaboração de relatório final a ser remetido ao CSMJ.</span>
                          </div>
                        </label>
                        {relatorioFinal && (
                          <div className="pl-7">
                            <label className="text-[10px] font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer flex items-center gap-1 bg-white border border-slate-200 px-2 py-1 rounded max-w-xs">
                              <Paperclip size={10} />
                              <span>Anexar Relatório Final</span>
                              <input type="file" multiple onChange={(e) => handleFileAttach('relatorio_final', e.target.files)} className="hidden" />
                            </label>
                            <span className="text-[10px] text-slate-400 mt-1 block">({anexos['relatorio_final']?.length || 0} ficheiros)</span>
                          </div>
                        )}
                        {renderDateAndFileList('relatorio_final', relatorioFinal)}
                      </div>

                      {/* Checkbox Departamento Legal */}
                      <div className="p-3 bg-slate-50 rounded-xl border border-slate-205 space-y-2">
                        <label className="flex items-start gap-2.5 cursor-pointer">
                          <input 
                            type="checkbox" 
                            checked={apresentacaoDL} 
                            onChange={() => handleCheckboxToggle('apres_dep_legal', apresentacaoDL, setApresentacaoDL)} 
                            className="w-4.5 h-4.5 accent-indigo-600 cursor-pointer"
                          />
                          <div>
                            <span className="text-xs font-bold text-slate-800 block">Apresentação ao Departamento Legal</span>
                            <span className="text-[10px] text-slate-450 block mt-0.5">Apresentação do relatório ao Departamento Legal que analisa toda a documentação do processo.</span>
                          </div>
                        </label>
                        {apresentacaoDL && (
                          <div className="pl-7">
                            <label className="text-[10px] font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer flex items-center gap-1 bg-white border border-slate-202 px-2 py-1 rounded max-w-xs">
                              <Paperclip size={10} />
                              <span>Ofício de Apresentação</span>
                              <input type="file" multiple onChange={(e) => handleFileAttach('apres_dep_legal', e.target.files)} className="hidden" />
                            </label>
                            <span className="text-[10px] text-slate-400 mt-1 block">({anexos['apres_dep_legal']?.length || 0} ficheiros)</span>
                          </div>
                        )}
                        {renderDateAndFileList('apres_dep_legal', apresentacaoDL)}

                        {apresentacaoDL && (
                          <div className="pl-7 space-y-4 pt-4 border-t border-slate-200 mt-3">
                            <p className="text-xs font-black text-slate-700 uppercase tracking-wider">Apresentação ao Departamento Legal (Selecione uma opção):</p>
                            <div className="flex gap-4">
                              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800 cursor-pointer select-none">
                                <input 
                                  type="radio" 
                                  name="dlInconsistenciasRadio" 
                                  value="deteta" 
                                  checked={dlInconsistencias === 'deteta'}
                                  onChange={() => setDlInconsistencias('deteta')}
                                  className="w-4.5 h-4.5 accent-indigo-600 cursor-pointer"
                                />
                                <span>Deteta inconsistências/erros</span>
                              </label>

                              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800 cursor-pointer select-none">
                                <input 
                                  type="radio" 
                                  name="dlInconsistenciasRadio" 
                                  value="nao_deteta" 
                                  checked={dlInconsistencias === 'nao_deteta'}
                                  onChange={() => setDlInconsistencias('nao_deteta')}
                                  className="w-4.5 h-4.5 accent-indigo-600 cursor-pointer"
                                />
                                <span>Não deteta inconsistências/erros</span>
                              </label>
                            </div>

                            {/* Flow for "Deteta inconsistências/erros" */}
                            {dlInconsistencias === 'deteta' && (
                              <div className="space-y-4 pl-4 border-l-2 border-red-200 pt-2 mt-2">
                                <p className="text-[11px] font-black text-red-700 uppercase tracking-wider">Opções e Trâmites de Inconsistência:</p>
                                
                                {/* 1. Remessa ao Plenário / Comissão Permanente para decisão */}
                                <div className="space-y-2 p-3 bg-white border border-slate-150 rounded-xl shadow-2xs">
                                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                                    <input 
                                      type="checkbox" 
                                      checked={dlRemessaPlenario} 
                                      onChange={() => handleCheckboxToggle('dl_remessa_plenario_doc', dlRemessaPlenario, setDlRemessaPlenario)}
                                      className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-600 shrink-0 mt-0.5 cursor-pointer"
                                    />
                                    <div>
                                      <span className="text-xs font-bold text-slate-800 block">Remessa ao Plenário / Comissão Permanente para decisão</span>
                                      <span className="text-[10px] text-slate-450 block mt-0.5">Envio do processo à decisão coletiva.</span>
                                    </div>
                                  </label>
                                  {renderDateAndFileList('dl_remessa_plenario_doc', dlRemessaPlenario)}
                                </div>

                                {/* 2. Decide a devolução ao instrutor para sanação */}
                                <div className="space-y-2 p-3 bg-white border border-slate-150 rounded-xl shadow-2xs">
                                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                                    <input 
                                      type="checkbox" 
                                      checked={dlDecideDevolucao} 
                                      onChange={() => handleCheckboxToggle('dl_decide_devolucao_doc', dlDecideDevolucao, setDlDecideDevolucao)}
                                      className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-600 shrink-0 mt-0.5 cursor-pointer"
                                    />
                                    <div>
                                      <span className="text-xs font-bold text-slate-800 block">Decide a devolução ao instrutor para sanação</span>
                                      <span className="text-[10px] text-slate-450 block mt-0.5">Decisão de retornar o processo para saneamento.</span>
                                    </div>
                                  </label>
                                  {renderDateAndFileList('dl_decide_devolucao_doc', dlDecideDevolucao)}
                                </div>

                                {/* 3. Devolução ao instrutor */}
                                <div className="space-y-2 p-3 bg-white border border-slate-150 rounded-xl shadow-2xs">
                                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                                    <input 
                                      type="checkbox" 
                                      checked={dlDevolucaoInstrutor} 
                                      onChange={() => handleCheckboxToggle('dl_devolucao_instrutor_doc', dlDevolucaoInstrutor, setDlDevolucaoInstrutor)}
                                      className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-600 shrink-0 mt-0.5 cursor-pointer"
                                    />
                                    <div>
                                      <span className="text-xs font-bold text-slate-800 block">Devolução ao instrutor</span>
                                      <span className="text-[10px] text-slate-450 block mt-0.5">Remessa física ou digital ao instrutor designado.</span>
                                    </div>
                                  </label>
                                  {renderDateAndFileList('dl_devolucao_instrutor_doc', dlDevolucaoInstrutor)}
                                </div>

                                {/* 4. Instrutor sana inconsistências/erros */}
                                <div className="space-y-2 p-3 bg-white border border-slate-150 rounded-xl shadow-2xs">
                                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                                    <input 
                                      type="checkbox" 
                                      checked={dlSanaInconsistencia} 
                                      onChange={() => handleCheckboxToggle('dl_sana_inconsistencia_doc', dlSanaInconsistencia, setDlSanaInconsistencia)}
                                      className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-600 shrink-0 mt-0.5 cursor-pointer"
                                    />
                                    <div>
                                      <span className="text-xs font-bold text-slate-800 block">Instrutor sana inconsistências/erros</span>
                                      <span className="text-[10px] text-slate-450 block mt-0.5">Correção definitiva de erros cometidos durante o processo.</span>
                                    </div>
                                  </label>
                                  {renderDateAndFileList('dl_sana_inconsistencia_doc', dlSanaInconsistencia)}
                                </div>

                                {/* Shared concluding options shown here too */}
                                {dlSanaInconsistencia && (
                                  <div className="space-y-4 pt-4 border-t border-slate-200 mt-4">
                                    <p className="text-[11px] font-black text-indigo-700 uppercase tracking-wider">Trâmites Subsequentes após Sanação:</p>
                                    {renderSharedConcludingFlow()}
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Flow for "Não deteta inconsistências/erros" */}
                            {dlInconsistencias === 'nao_deteta' && (
                              <div className="space-y-4 pl-4 border-l-2 border-emerald-200 pt-2 mt-2">
                                <p className="text-[11px] font-black text-emerald-700 uppercase tracking-wider">Trâmites Subsequentes (Sem Inconsistências):</p>
                                {renderSharedConcludingFlow()}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {/* CARD 7: Análise do Departamento Legal (Cycles) */}
            {(conclusaoIndicios === 'existem' && acusaoApresentacaoDL) && !arquivado && (
              <motion.div 
                id="sec-inconsistencias-dl" 
                layout 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white p-6 rounded-2xl border-2 border-slate-200 shadow-xs space-y-4"
              >
                <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                  <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg"><CheckCircle2 size={18} /></span>
                  <div>
                    <h4 className="text-sm font-black text-slate-900 uppercase tracking-widest font-mono">7. Ciclos do Departamento Legal</h4>
                    <p className="text-[10px] text-slate-500">Validação e verificação de erros no processo enviado ao Departamento Legal.</p>
                  </div>
                </div>

                <div className="space-y-4">
                  {dlCycles.map((cycle, idx) => (
                    <div key={`dl-cycle-${cycle.id || 'new'}-${idx}`} className="p-4 bg-slate-50 border border-slate-205 rounded-xl space-y-3 relative">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-indigo-700 uppercase tracking-widest font-mono">Ciclo #{idx + 1} de Análise</span>
                        {dlCycles.length > 1 && idx === dlCycles.length - 1 && (
                          <button 
                            type="button" 
                            onClick={() => setDlCycles(dlCycles.slice(0, -1))}
                            className="text-[10px] font-bold text-red-600 hover:text-red-700 cursor-pointer"
                          >
                            Excluir Ciclo
                          </button>
                        )}
                      </div>

                      <p className="text-[11px] font-black text-slate-700">Departamento Legal deteta inconsistências/erros no processo?</p>
                      
                      <div className="flex gap-4">
                        <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800 cursor-pointer select-none">
                          <input 
                            type="radio" 
                            name={`inc-${idx}`} 
                            value="deteta" 
                            checked={cycle.inconsistencias === 'deteta'}
                            onChange={() => {
                              const updated = [...dlCycles];
                              updated[idx].inconsistencias = 'deteta';
                              setDlCycles(updated);
                              
                              const key = `inconsistencias_c${idx}`;
                              if (!datasAtos[key]) {
                                setDatasAtos(prev => ({ ...prev, [key]: getTodayString() }));
                              }
                            }}
                            className="w-4.5 h-4.5 accent-indigo-600 cursor-pointer"
                          />
                          <span>Sim, deteta</span>
                        </label>

                        <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800 cursor-pointer select-none">
                          <input 
                            type="radio" 
                            name={`inc-${idx}`} 
                            value="nao_deteta" 
                            checked={cycle.inconsistencias === 'nao_deteta'}
                            onChange={() => {
                              const updated = [...dlCycles];
                              updated[idx].inconsistencias = 'nao_deteta';
                              setDlCycles(updated);
                              
                              const key = `inconsistencias_c${idx}`;
                              if (!datasAtos[key]) {
                                setDatasAtos(prev => ({ ...prev, [key]: getTodayString() }));
                              }
                            }}
                            className="w-4.5 h-4.5 accent-indigo-600 cursor-pointer"
                          />
                          <span>Não deteta (Siga para Plenário)</span>
                        </label>
                      </div>
                      {cycle.inconsistencias && renderDateField(`inconsistencias_c${idx}`)}

                      {cycle.inconsistencias === 'deteta' && (
                        <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="space-y-3 pt-2.5 border-t border-slate-200 pl-2">
                          <p className="text-[10px] font-black text-red-800 uppercase">Trâmites de Inconsistências:</p>

                          {[
                            { label: 'Departamento Legal elabora proposta de devolução', key: 'remessaPlenario' },
                            { label: 'Plenário ou Comissão Permanente decide pela devolução', key: 'decideDevolucao' },
                            { label: 'Ofício de devolução remetido ao instrutor', key: 'devolucaoInstrutor' },
                            { label: 'Instrutor sana a inconsistência e devolve ao Departamento Legal', key: 'sanaInconsistencia' },
                          ].map((field) => {
                            const checked = !!cycle[field.key as keyof typeof cycle];
                            return (
                              <div key={field.key} className="space-y-2">
                                <label className="flex items-start gap-2 cursor-pointer select-none">
                                  <input 
                                    type="checkbox" 
                                    checked={checked} 
                                    onChange={() => {
                                      const updated = [...dlCycles];
                                      const nextVal = !checked;
                                      (updated[idx][field.key as keyof typeof cycle] as any) = nextVal;
                                      setDlCycles(updated);
                                      
                                      const dateKey = `${field.key}_c${idx}`;
                                      if (nextVal) {
                                        if (!datasAtos[dateKey]) {
                                          setDatasAtos(prev => ({ ...prev, [dateKey]: getTodayString() }));
                                        }
                                      } else {
                                        setDatasAtos(prev => {
                                          const copy = { ...prev };
                                          delete copy[dateKey];
                                          return copy;
                                        });
                                      }
                                    }}
                                    className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-600 shrink-0 mt-0.5"
                                  />
                                  <span className="text-xs text-slate-850 font-semibold">{field.label}</span>
                                </label>

                                {checked && (
                                  <div className="pl-6 flex items-center gap-2">
                                    <label className="text-[9px] font-bold text-indigo-600 bg-white border border-indigo-200 px-2 py-1 rounded cursor-pointer">
                                      Anexar Documento
                                      <input 
                                        type="file" 
                                        multiple 
                                        onChange={(e) => handleFileAttach(`${field.key}_c${idx}`, e.target.files)} 
                                        className="hidden" 
                                      />
                                    </label>
                                    <span className="text-[9px] text-slate-400">({anexos[`${field.key}_c${idx}`]?.length || 0} ficheiros)</span>
                                  </div>
                                )}
                                {renderDateAndFileList(`${field.key}_c${idx}`, checked)}
                              </div>
                            );
                          })}

                          {cycle.sanaInconsistencia && idx === dlCycles.length - 1 && (
                            <button 
                              type="button" 
                              onClick={() => {
                                setDlCycles([...dlCycles, {
                                  id: Math.random().toString(),
                                  inconsistencias: null,
                                  remessaPlenario: false,
                                  decideDevolucao: false,
                                  devolucaoInstrutor: false,
                                  sanaInconsistencia: false,
                                }]);
                              }}
                              className="mt-2 w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-lg transition"
                            >
                              Iniciar Novo Ciclo de Inconsistência
                            </button>
                          )}
                        </motion.div>
                      )}
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {/* CARD 8: Parecer & Plenário Final (Decisão) */}
            {((conclusaoIndicios === 'nao_existem' && apresentacaoDL) || (conclusaoIndicios === 'existem' && acusaoApresentacaoDL)) && dlCycles[dlCycles.length - 1]?.inconsistencias === 'nao_deteta' && !arquivado && (
              <motion.div 
                id="sec-plenario-final" 
                layout 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white p-6 rounded-2xl border-2 border-slate-200 shadow-xs space-y-4"
              >
                <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                  <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg"><Scale size={18} /></span>
                  <div>
                    <h4 className="text-sm font-black text-slate-900 uppercase tracking-widest">8. Pareceres e Deliberação Plenária Final</h4>
                    <p className="text-[10px] text-slate-500">Etapa final de deliberação onde o plenário profere o veredicto definitivo.</p>
                  </div>
                </div>

                <div className="space-y-4">
                  {[
                    { label: 'Parecer elaborado e remetido ao Secretário-Geral', key: 'faseSeguinteParecer', state: faseSeguinteParecer, setter: setFaseSeguinteParecer },
                    { label: 'Secretaria-Geral remete ao Presidente do CSMJ', key: 'faseSeguinteEnvioPres', state: faseSeguinteEnvioPres, setter: setFaseSeguinteEnvioPres },
                    { label: 'Convocação do Plenário pelo Presidente', key: 'faseSeguinteConvocacao', state: faseSeguinteConvocacao, setter: setFaseSeguinteConvocacao },
                  ].map((field) => (
                    <div key={field.key} className="p-3 bg-slate-50 rounded-xl border border-slate-205 space-y-2.5">
                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input 
                          type="checkbox" 
                          checked={field.state} 
                          onChange={() => handleCheckboxToggle(field.key, field.state, field.setter)}
                          className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-600 shrink-0 mt-0.5"
                        />
                        <span className="text-xs font-bold text-slate-805 block">{field.label}</span>
                      </label>

                      {field.state && (
                        <div className="pl-7">
                          <label className="text-[10px] font-bold text-indigo-600 bg-white border border-slate-200 px-2 py-1 rounded cursor-pointer flex items-center justify-center gap-1 max-w-xs">
                            <Paperclip size={10} />
                            <span>Anexar Ofício / Documento</span>
                            <input type="file" multiple onChange={(e) => handleFileAttach(field.key, e.target.files)} className="hidden" />
                          </label>
                          <span className="text-[10px] text-slate-400 mt-1 block">({anexos[field.key]?.length || 0} ficheiros)</span>
                        </div>
                      )}
                      {renderDateAndFileList(field.key, field.state)}
                    </div>
                  ))}

                  {faseSeguinteConvocacao && (
                    <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="p-3 bg-indigo-50/55 rounded-xl border border-indigo-150 space-y-3">
                      <p className="text-xs font-black text-indigo-950 uppercase tracking-widest leading-none">Deliberação Final do Plenário:</p>
                      
                      <div className="flex gap-4">
                        <button 
                          type="button" 
                          onClick={() => setDecisionWithDate('convocaoDecisao', 'sancoes', setConvocaoDecisao)}
                          className={`flex-1 py-1.5 text-xs font-bold rounded border transition ${
                            convocaoDecisao === 'sancoes' ? 'bg-indigo-700 text-white border-indigo-700' : 'bg-white text-slate-600'
                          }`}
                        >
                          Aplicar Sanção
                        </button>
                        <button 
                          type="button" 
                          onClick={() => setDecisionWithDate('convocaoDecisao', 'arquivamento', setConvocaoDecisao)}
                          className={`flex-1 py-1.5 text-xs font-bold rounded border transition ${
                            convocaoDecisao === 'arquivamento' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-600'
                          }`}
                        >
                          Arquivar Definitivamente
                        </button>
                      </div>
                      {convocaoDecisao && renderDateField('convocaoDecisao')}

                      {convocaoDecisao === 'sancoes' && (
                        <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-2.5 shadow-3xs max-w-md mt-2">
                          <p className="text-[10px] font-extrabold uppercase text-indigo-750 tracking-wider">Selecione as Sanções Aplicadas (com checkbox):</p>
                          <div className="grid grid-cols-1 gap-2 border-t border-slate-100 pt-2">
                            {[
                              { id: 'advertencia', label: 'Advertência' },
                              { id: 'repreensao_registada', label: 'Repreensão Registada' },
                              { id: 'multa', label: 'Multa' },
                              { id: 'despromocao', label: 'Despromoção' },
                              { id: 'transferencia_compulsiva', label: 'Transferência Compulsiva' },
                              { id: 'inactividade', label: 'Inactividade' },
                              { id: 'aposentacao_compulsiva', label: 'Aposentação Compulsiva' },
                              { id: 'demissao', label: 'Demissão' },
                              { id: 'expulsao', label: 'Expulsão' },
                            ].map((sancao) => {
                              const isChecked = sancoesAplicadas.includes(sancao.id);
                              return (
                                <label key={sancao.id} className="flex items-center gap-2 cursor-pointer select-none py-0.5 hover:bg-slate-50 rounded px-1 transition">
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => {
                                      if (isChecked) {
                                        setSancoesAplicadas(sancoesAplicadas.filter(x => x !== sancao.id));
                                      } else {
                                        setSancoesAplicadas([...sancoesAplicadas, sancao.id]);
                                      }
                                    }}
                                    className="w-4 h-4 accent-indigo-600 rounded cursor-pointer"
                                  />
                                  <span className="text-xs text-slate-700 font-semibold">{sancao.label}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {convocaoDecisao && (
                        <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
                          <label className="text-[10px] font-bold text-indigo-600 bg-white border px-3 py-1.5 rounded-lg border-indigo-200 hover:bg-slate-50 cursor-pointer flex items-center gap-1">
                            <Paperclip size={11} />
                            <span>Anexar Ata do Plenário / Acórdão</span>
                            <input type="file" multiple onChange={(e) => handleFileAttach('deliberacao_final_ata', e.target.files)} className="hidden" />
                          </label>
                          <span className="text-[10px] text-slate-400">({anexos['deliberacao_final_ata']?.length || 0} ficheiros)</span>
                        </div>
                      )}
                      {renderDateAndFileList('deliberacao_final_ata', !!convocaoDecisao)}

                      {/* Checkbox for Comunicação ao arguido - requested by user */}
                      {convocaoDecisao && (
                        <div id="sec-comunicacao-arguido" className="pt-3 border-t border-slate-200 mt-3 space-y-2">
                          <label className="flex items-start gap-2.5 cursor-pointer select-none">
                            <input 
                              type="checkbox" 
                              checked={comunicacaoArguido} 
                              onChange={() => handleCheckboxToggle('fase_comunicacao_arguido_doc', comunicacaoArguido, setComunicacaoArguido)}
                              className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-600 shrink-0 mt-0.5 cursor-pointer"
                            />
                            <div>
                              <span className="text-xs font-bold text-slate-800 block">Comunicação ao arguido</span>
                              <span className="text-[10px] text-slate-455 block mt-0.5">Notificação formal da deliberação plenária ao arguido. (Marcação conclui o processo)</span>
                            </div>
                          </label>
                          {comunicacaoArguido && (
                            <div className="pl-7 pt-1">
                              <label className="text-[10px] font-bold text-indigo-600 bg-white border border-slate-200 px-2.5 py-1 rounded-lg hover:bg-slate-50 cursor-pointer inline-flex items-center gap-1 transition">
                                <Paperclip size={10} />
                                <span>Anexar Ofício de Notificação</span>
                                <input type="file" multiple onChange={(e) => handleFileAttach('fase_comunicacao_arguido_doc', e.target.files)} className="hidden" />
                              </label>
                              <span className="text-[10px] text-slate-450 ml-2 inline-block">({anexos['fase_comunicacao_arguido_doc']?.length || 0} ficheiros)</span>
                            </div>
                          )}
                          {renderDateAndFileList('fase_comunicacao_arguido_doc', comunicacaoArguido)}
                        </div>
                      )}
                    </motion.div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Core Footer Save panel */}
          <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 text-center space-y-3 mt-4">
            <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">Gravar e Finalizar Processo</h4>
            <p className="text-[11px] text-slate-500 font-medium">Todas as alterações efetuadas acima são salvas em tempo real em rascunhos. Clique abaixo para salvar tudo com segurança e retornar.</p>
            <div className="flex gap-4 justify-center">
              <button 
                type="button" 
                onClick={onCancel}
                className="px-6 py-2 bg-slate-150 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition"
              >
                Voltar ao Painel
              </button>
              <button 
                type="button" 
                onClick={() => handleSaveProgress(true)}
                className="px-6 py-2 bg-indigo-700 hover:bg-indigo-800 text-white font-extrabold text-xs rounded-xl shadow-xs transition"
              >
                Concluir Operação
              </button>
            </div>
          </div>
        </div>
      </div>
     </div>
    );
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 15 }} 
      animate={{ opacity: 1, y: 0 }} 
      className={`${viewMode === 'timeline' ? 'max-w-6xl' : 'max-w-2xl'} w-full mx-auto bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden transition-all duration-300`}
    >
      {/* Wizard Header bar with quick saving options */}
      <div className="bg-slate-50 border-b border-slate-105 px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-sm">
        <div className="flex items-center gap-2">
          <FolderClosed size={18} className="text-indigo-600" />
          <span className="font-extrabold text-slate-700">
            {activeProcessId ? `Editar Processo #${activeProcessId}` : 'Criar Novo Processo'}
          </span>
          {arguido.nome && (
            <span className="text-slate-400 font-medium truncate max-w-[150px]">
              ({arguido.nome})
            </span>
          )}
        </div>

        <div className="flex items-center gap-4">
          {/* Segmented View Mode Toggle */}
          <div className="bg-slate-200/60 p-0.5 rounded-lg flex items-center border border-slate-250 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={`px-3 py-1.5 rounded-md text-xs font-black transition flex items-center gap-1 cursor-pointer ${
                viewMode === 'timeline'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              🗺️ Timeline
            </button>
            <button
              type="button"
              onClick={() => setViewMode('wizard')}
              className={`px-3 py-1.5 rounded-md text-xs font-black transition flex items-center gap-1 cursor-pointer ${
                viewMode === 'wizard'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              📖 Clássico
            </button>
          </div>

          <div className="flex items-center gap-2">
            {saveStatus && (
              <span className={`text-xs font-bold px-2 py-1 rounded-md ${
                saveStatus.includes('Erro') ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-700'
              }`}>
                {saveStatus}
              </span>
            )}
            
            <button
              onClick={() => onCancel()}
              title="Voltar à Página Inicial"
              className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg border border-slate-200 transition flex items-center gap-1 font-bold text-xs cursor-pointer shadow-xs"
            >
              <Home size={14} className="text-indigo-600" />
              <span className="hidden sm:inline">Página Inicial</span>
            </button>

            <button
              onClick={() => handleSaveProgress(false)}
              title="Gravar Progresso Atual"
              className="p-2 bg-white text-slate-600 hover:text-indigo-700 rounded-lg border border-slate-200 hover:border-indigo-200 transition flex items-center gap-1 font-bold text-xs cursor-pointer shadow-xs"
            >
              <Save size={14} />
              <span className="hidden sm:inline">Gravar</span>
            </button>

            <button
              onClick={() => handleSaveProgress(true)}
              className="px-3.5 py-2 bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-xs rounded-lg shadow-sm flex items-center gap-1.5 transition cursor-pointer"
            >
              <span>Gravar e Sair</span>
            </button>
          </div>
        </div>
      </div>

      <div className="p-8 sm:p-10">
        {/* Local Toast Confirmations */}
        <AnimatePresence>
          {localToast && (
            <motion.div
              initial={{ opacity: 0, y: -10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className={`p-4 mb-6 rounded-xl border text-xs font-extrabold flex items-center gap-3 ${
                localToast.type === 'success' 
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200' 
                  : 'bg-indigo-50 text-indigo-800 border-indigo-200'
              }`}
            >
              <Sparkles size={16} className="text-indigo-600 shrink-0" />
              <span>{localToast.message}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {viewMode === 'timeline' ? (
          renderTimelineLayout()
        ) : (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <p className="text-xs font-extrabold text-indigo-600 uppercase tracking-widest">
                  Passo {step} de 3
                </p>
                <h2 className="text-2xl sm:text-3xl font-black text-slate-800 tracking-tight mt-1">
                  {step === 1 ? 'Identificação do Arguido' : step === 2 ? 'Conhecimento dos Factos' : 'Fases Processuais'}
                </h2>
              </div>
            </div>

        {/* Interactive Tab Stepper */}
        <div className="flex border-b border-indigo-50/50 pb-5 mb-8 overflow-x-auto scrollbar-none gap-2">
          {[
            { num: 1, label: '1. Identificação' },
            { num: 2, label: '2. Via de Conhecimento' },
            { num: 3, label: '3. Tramitação e Fases' }
          ].map((s) => {
            // Is this step clickable?
            const isEditing = activeProcessId !== undefined;
            const hasStep1Filled = numeroProcesso.trim() !== '' && arguido.nome.trim() !== '';
            const hasStep2Filled = hasStep1Filled && facto.tipo !== null;

            const canClick = isEditing ||
              (s.num === 1) ||
              (s.num === 2 && hasStep1Filled) ||
              (s.num === 3 && hasStep2Filled);

            return (
              <button
                key={s.num}
                type="button"
                disabled={!canClick}
                onClick={() => setStep(s.num)}
                className={`flex items-center gap-2 px-4 py-2 text-xs font-black transition-all border whitespace-nowrap cursor-pointer rounded-xl ${
                  step === s.num
                    ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                    : canClick
                    ? 'bg-slate-50 border-slate-205 text-slate-650 hover:bg-slate-100 hover:text-slate-800'
                    : 'bg-white border-slate-100 text-slate-350 cursor-not-allowed opacity-50'
                }`}
              >
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>
        
        <AnimatePresence mode="wait">
          {step === 1 ? (
            <motion.div key="step1" initial={{ x: 20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -25, opacity: 0 }}>
              <div className="space-y-6">
                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">
                    Número do Processo <span className="text-red-500">*</span>
                  </label>
                  <input 
                    type="text" 
                    placeholder="Ex: Proc. nº 12/2026/CSMJ"
                    value={numeroProcesso}
                    onChange={(e) => setNumeroProcesso(e.target.value)}
                    className="w-full p-4 border-2 border-slate-200 rounded-xl focus:border-indigo-600 focus:outline-none transition font-semibold font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">
                    Data de Instauração / Entrada <span className="text-red-500">*</span>
                  </label>
                  <input 
                    type="date" 
                    value={dataProcesso}
                    onChange={(e) => setDataProcesso(e.target.value)}
                    className="w-full p-4 border-2 border-slate-200 rounded-xl focus:border-indigo-600 focus:outline-none transition font-semibold font-mono text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">
                    Qualidade do arguido <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={arguido.cargoArguido || ''}
                    onChange={(e) => {
                      const cargo = e.target.value as any;
                      setArguido({ nome: '', nuit: '', tribunal: arguido.tribunal || '', cargoArguido: cargo });
                    }}
                    className="w-full p-4 border-2 border-slate-200 rounded-xl focus:border-indigo-600 focus:outline-none transition font-semibold bg-white cursor-pointer text-slate-800"
                  >
                    <option value="">-- Seleccione a qualidade de arguido --</option>
                    <option value="juiz">Juiz</option>
                    <option value="oficial">Oficial de Justiça</option>
                    <option value="assistente">Assistente de Oficial de Justiça</option>
                  </select>
                </div>

                {arguido.cargoArguido && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-black text-slate-500 uppercase tracking-widest">
                        Nome do arguido <span className="text-red-500">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowQuickAddArguido(!showQuickAddArguido)}
                        className="text-xs font-black text-indigo-700 hover:text-indigo-850 hover:underline cursor-pointer"
                      >
                        {showQuickAddArguido ? '← Seleccionar Registado' : '➕ Criar Novo Rápido'}
                      </button>
                    </div>

                    {!showQuickAddArguido ? (
                      <ActorSelect
                        label="Nome do arguido"
                        placeholder={`-- Selecione o ${
                          arguido.cargoArguido === 'juiz' ? 'Juiz' : 
                          arguido.cargoArguido === 'oficial' ? 'Oficial de Justiça' : 
                          'Assistente de Oficial de Justiça'
                        } --`}
                        options={allJuizes.filter(j => {
                          if (arguido.cargoArguido === 'juiz') return !j.cargo || j.cargo === 'juiz';
                          return j.cargo === arguido.cargoArguido;
                        })}
                        valueId={allJuizes.find(j => j.nome === arguido.nome)?.id}
                        onChange={(id, name) => {
                          if (id) {
                            const found = allJuizes.find(j => j.id === id);
                            setArguido({
                              nome: name,
                              nuit: found?.nuit || '',
                              tribunal: found?.moradas?.[0]?.endereco || arguido.tribunal || '',
                              cargoArguido: arguido.cargoArguido
                            });
                          } else {
                            setArguido({
                              nome: '',
                              nuit: '',
                              tribunal: arguido.tribunal,
                              cargoArguido: arguido.cargoArguido
                            });
                          }
                        }}
                        emptyMessage={`Nenhum ${
                          arguido.cargoArguido === 'juiz' ? 'Juiz' : 
                          arguido.cargoArguido === 'oficial' ? 'Oficial de Justiça' : 
                          'Assistente de Oficial de Justiça'
                        } cadastrado.`}
                      />
                    ) : (
                      <div className="bg-slate-50 p-4 rounded-xl border-2 border-dashed border-slate-200 space-y-3">
                        <p className="text-xs font-bold text-slate-500">Novo {arguido.cargoArguido === 'juiz' ? 'Juiz' : arguido.cargoArguido === 'oficial' ? 'Oficial de Justiça' : 'Assistente de Oficial de Justiça'}:</p>
                        <div className="space-y-2">
                          <input
                            type="text"
                            placeholder="Nome Completo"
                            value={newArguidoNome}
                            onChange={(e) => setNewArguidoNome(e.target.value)}
                            className="w-full p-3 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-hidden focus:border-indigo-600 bg-white"
                          />
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              placeholder="NUIT (Opcional)"
                              value={newArguidoNuit}
                              onChange={(e) => setNewArguidoNuit(e.target.value)}
                              className="p-3 border border-slate-200 rounded-xl text-xs font-mono focus:outline-hidden bg-white"
                            />
                            <input
                              type="text"
                              placeholder="Tribunal / Sector (Opcional)"
                              value={newArguidoTribunal}
                              onChange={(e) => setNewArguidoTribunal(e.target.value)}
                              className="p-3 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-hidden bg-white"
                            />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!newArguidoNome.trim()) {
                              alert('O nome é obrigatório.');
                              return;
                            }
                            try {
                              const newId = await db.juizes.add({
                                nome: newArguidoNome.trim(),
                                nuit: newArguidoNuit.trim() || undefined,
                                cargo: arguido.cargoArguido,
                                moradas: newArguidoTribunal.trim() ? [{ endereco: newArguidoTribunal.trim(), isNotification: false }] : []
                              });
                              const updatedList = await db.juizes.toArray();
                              setAllJuizes(updatedList);
                              setArguido({
                                nome: newArguidoNome.trim(),
                                nuit: newArguidoNuit.trim(),
                                tribunal: newArguidoTribunal.trim() || arguido.tribunal || '',
                                cargoArguido: arguido.cargoArguido
                              });
                              setNewArguidoNome('');
                              setNewArguidoNuit('');
                              setNewArguidoTribunal('');
                              setShowQuickAddArguido(false);
                            } catch (err) {
                              console.error(err);
                            }
                          }}
                          className="px-4 py-2 bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-xs rounded-xl transition cursor-pointer"
                        >
                          Confirmar Registo e Escolha
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {arguido.nome && (
                  <motion.div initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
                    <div>
                      <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">
                        NUIT (Ficha Administrativa)
                      </label>
                      <input 
                        type="text" 
                        readOnly
                        value={arguido.nuit}
                        className="w-full p-4 border-2 border-slate-105 bg-slate-50 text-slate-500 rounded-xl focus:outline-none transition font-semibold font-mono"
                        placeholder="Não definido"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">
                        Tribunal / Secção Delegada
                      </label>
                      <input 
                        type="text" 
                        placeholder="Ex: Tribunal Judicial da Província de Maputo"
                        value={arguido.tribunal || ''}
                        onChange={(e) => setArguido({ ...arguido, tribunal: e.target.value })}
                        className="w-full p-4 border-2 border-slate-200 rounded-xl focus:border-indigo-600 focus:outline-none transition font-semibold text-slate-800 bg-white"
                      />
                    </div>
                  </motion.div>
                )}

                {/* Instrutor do Processo */}
                <div className="bg-slate-50 border border-slate-200 p-5 rounded-2xl space-y-4">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-black text-slate-500 uppercase tracking-widest">
                      Instrutor do Processo <span className="text-red-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowQuickAddInstrutor(!showQuickAddInstrutor)}
                      className="text-xs font-black text-indigo-700 hover:text-indigo-850 hover:underline cursor-pointer"
                    >
                      {showQuickAddInstrutor ? '← Seleccionar Registado' : '➕ Criar Novo Rápido'}
                    </button>
                  </div>

                  {!showQuickAddInstrutor ? (
                    <ActorSelect
                      label="Instrutor do Processo"
                      placeholder="-- Selecione o Instrutor do Processo --"
                      options={allInstrutores}
                      valueId={instrutorId}
                      onChange={(id, name) => {
                        setInstrutorId(id);
                        setInstrutorNome(name);
                      }}
                      emptyMessage="Nenhum Instrutor cadastrado."
                    />
                  ) : (
                    <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
                      <p className="text-xs font-bold text-slate-500">Novo Instrutor:</p>
                      <div className="space-y-2">
                        <input
                          type="text"
                          placeholder="Nome Completo do Instrutor"
                          value={newInstrutorNome}
                          onChange={(e) => setNewInstrutorNome(e.target.value)}
                          className="w-full p-3 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-hidden focus:border-indigo-600 bg-white"
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            placeholder="NUIT (Opcional)"
                            value={newInstrutorNuit}
                            onChange={(e) => setNewInstrutorNuit(e.target.value)}
                            className="p-2 border border-slate-200 rounded text-xs font-mono focus:outline-hidden bg-white"
                          />
                          <input
                            type="email"
                            placeholder="Email (Opcional)"
                            value={newInstrutorEmail}
                            onChange={(e) => setNewInstrutorEmail(e.target.value)}
                            className="p-2 border border-slate-200 rounded text-xs focus:outline-hidden bg-white"
                          />
                          <input
                            type="text"
                            placeholder="Telefone (Opcional)"
                            value={newInstrutorTelefone}
                            onChange={(e) => setNewInstrutorTelefone(e.target.value)}
                            className="p-2 border border-slate-200 rounded text-xs focus:outline-hidden bg-white"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!newInstrutorNome.trim()) {
                            alert('O nome do instrutor é obrigatório.');
                            return;
                          }
                          try {
                            const newId = await db.instrutores.add({
                              nome: newInstrutorNome.trim(),
                              nuit: newInstrutorNuit.trim() || undefined,
                              email: newInstrutorEmail.trim() || undefined,
                              telefone: newInstrutorTelefone.trim() || undefined,
                              cargo: 'instrutor'
                            });
                            const updatedList = await db.instrutores.toArray();
                            setAllInstrutores(updatedList);
                            setInstrutorId(newId);
                            setInstrutorNome(newInstrutorNome.trim());
                            setNewInstrutorNome('');
                            setNewInstrutorNuit('');
                            setNewInstrutorEmail('');
                            setNewInstrutorTelefone('');
                            setShowQuickAddInstrutor(false);
                          } catch (err) {
                            console.error(err);
                          }
                        }}
                        className="px-4 py-2 bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-xs rounded-xl transition cursor-pointer"
                      >
                        Confirmar Registo e Escolha
                      </button>
                    </div>
                  )}
                </div>

                {existingUser && (
                  <div 
                    onClick={useExisting} 
                    className="bg-indigo-50/50 p-4 rounded-xl border border-indigo-150 cursor-pointer hover:bg-indigo-100/70 transition flex items-start gap-3"
                  >
                    <Sparkles className="text-indigo-600 shrink-0 mt-0.5" size={18} />
                    <div>
                      <p className="text-sm font-bold text-indigo-950">Arguido com este NUIT/Nome já registado</p>
                      <p className="text-xs text-indigo-700/80 mt-0.5">Clique aqui para autocompletar com dados existentes ({existingUser.nome}).</p>
                    </div>
                  </div>
                )}

                {/* Attach docs during Step 1 */}
                <div className="pt-2">
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">
                    Anexar Nota de Culpa ou Documentos Iniciais (Opcional)
                  </label>
                  <div className="border-2 border-dashed border-slate-200 rounded-xl p-4 text-center hover:border-indigo-400 transition relative">
                    <input 
                      type="file" 
                      multiple 
                      onChange={(e) => handleFileAttach('step1', e.target.files)}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                    <Paperclip className="mx-auto text-slate-400 mb-1.5" size={20} />
                    <span className="text-xs font-bold text-indigo-600">Escolha ficheiros</span>
                    <span className="text-xs text-slate-400"> ou arraste para aqui</span>
                  </div>

                  {renderFileList('step1')}
                </div>

                <div className="pt-4 border-t border-slate-100 flex gap-3">
                  <button 
                    onClick={onCancel}
                    className="flex-1 py-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition flex items-center justify-center gap-2 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button 
                    onClick={() => {
                      if (!numeroProcesso.trim()) {
                        alert('Número do processo é obrigatório.');
                        return;
                      }
                      if (!dataProcesso) {
                        alert('A data de instauração / entrada é obrigatória.');
                        return;
                      }
                      if (!arguido.nome.trim()) {
                        alert('Nome do arguido é obrigatório.');
                        return;
                      }
                      if (!instrutorNome) {
                        alert('Por favor, indique ou registe um instrutor para conduzir o processo.');
                        return;
                      }
                      setStep(2);
                    }} 
                    className="flex-2 bg-indigo-700 text-white py-4 rounded-xl font-bold shadow-lg hover:bg-indigo-800 transition flex items-center justify-center gap-1 cursor-pointer"
                  >
                    Seguinte
                    <ArrowRight size={18} />
                  </button>
                </div>
              </div>
            </motion.div>
          ) : step === 2 ? (
            <motion.div key="step2" initial={{ x: 20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -25, opacity: 0 }}>
              <div className="space-y-6">
                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">
                    Via de conhecimento dos factos
                  </label>
                  <select 
                    value={facto.tipo}
                    onChange={(e) => setFacto({ tipo: e.target.value, detalhe: '' })} 
                    className="w-full p-4 border-2 border-slate-200 rounded-xl focus:border-indigo-600 focus:outline-none bg-white font-semibold text-slate-700"
                  >
                    <option value="">Selecione a via...</option>
                    <option value="Inspeção judicial">Inspeção judicial</option>
                    <option value="Conhecimento direto do CSMJ">Conhecimento direto do CSMJ</option>
                    <option value="Participação espontânea">Participação espontânea</option>
                  </select>
                </div>
                
                {facto.tipo === 'Inspeção judicial' && (
                  <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
                    <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">
                      Detalhe da inspeção
                    </label>
                    <select 
                      value={facto.detalhe}
                      onChange={(e) => setFacto({ ...facto, detalhe: e.target.value })} 
                      className="w-full p-4 border-2 border-slate-200 rounded-xl focus:border-indigo-600 focus:outline-none bg-white font-semibold text-slate-700"
                    >
                      <option value="">Selecione detalhe...</option>
                      <option value="Classificação final de medíocre">Classificação final de medíocre (Abre processo directo)</option>
                      <option value="Inspetor judicial deteta ou lhe é comunicado">Inspetor judicial deteta ou lhe é comunicado (Múltiplas fases)</option>
                    </select>
                  </motion.div>
                )}

                {facto.tipo === 'Participação espontânea' && (
                  <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
                    <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">
                      Detalhe da participação
                    </label>
                    <select 
                      value={facto.detalhe}
                      onChange={(e) => setFacto({ ...facto, detalhe: e.target.value })} 
                      className="w-full p-4 border-2 border-slate-200 rounded-xl focus:border-indigo-600 focus:outline-none bg-white font-semibold text-slate-700"
                    >
                      <option value="">Selecione detalhe...</option>
                      <option value="No CSMJ">No CSMJ</option>
                      <option value="Em outra entidade">Em outra entidade</option>
                    </select>
                  </motion.div>
                )}

                {/* Attach docs during Step 2 */}
                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">
                    Documento de Conhecimento / Auto de Inspeção (Opcional)
                  </label>
                  <div className="border-2 border-dashed border-slate-200 rounded-xl p-4 text-center hover:border-indigo-400 transition relative">
                    <input 
                      type="file" 
                      multiple 
                      onChange={(e) => handleFileAttach('step2', e.target.files)}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                    <Paperclip className="mx-auto text-slate-400 mb-1.5" size={20} />
                    <span className="text-xs font-bold text-indigo-600">Escolha ficheiros</span>
                    <span className="text-xs text-slate-400"> ou arraste para aqui</span>
                  </div>

                  {renderFileList('step2')}
                </div>
                
                <div className="pt-4 border-t border-slate-100 flex gap-4">
                  <button 
                    onClick={() => setStep(1)} 
                    className="flex-1 py-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition cursor-pointer"
                  >
                    Voltar
                  </button>
                  <button 
                    onClick={() => {
                      if (!facto.tipo) {
                        alert('Selecione a via de conhecimento.');
                        return;
                      }
                      handleNext();
                    }} 
                    className="flex-2 bg-indigo-700 text-white py-4 rounded-xl font-bold shadow-lg hover:bg-indigo-800 transition flex items-center justify-center gap-1 cursor-pointer"
                  >
                    Seguinte
                    <ArrowRight size={18} />
                  </button>
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div key="step3" initial={{ x: 20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -25, opacity: 0 }}>
              
              {arquivado ? (
                <div className="text-center py-12 px-6 bg-red-50/40 border-2 border-dashed border-red-200 rounded-2xl">
                  <AlertCircle className="mx-auto text-red-500 mb-4 animate-bounce" size={48} />
                  <p className="text-4xl font-black text-slate-800 tracking-tight">Processo Arquivado</p>
                  <p className="text-slate-500 font-medium text-sm mt-2 max-w-sm mx-auto">
                    A deliberação oficial culminou no arquivamento deste processo administrativo. Nenhum outro ato instrutório será efetuado.
                  </p>
                  <div className="mt-8 flex gap-4 max-w-xs mx-auto">
                    <button 
                      onClick={() => {
                        setArquivado(false);
                        setDecisaoInspecao(null);
                        setDecisao(null);
                      }}
                      className="flex-1 py-3 border border-slate-300 text-slate-600 rounded-xl text-xs font-bold bg-white hover:bg-slate-50 transition"
                    >
                      Alterar Decisão
                    </button>
                    <button 
                      onClick={() => handleSaveProgress(true)} 
                      className="flex-1 py-3 bg-red-600 text-white rounded-xl text-xs font-bold hover:bg-red-700 transition"
                    >
                      Terminar e Sair
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Progress stepper for Step 3 (innerSubSteps) */}
                  <div className="flex items-center gap-1.5 pb-4 mb-2 border-b border-slate-150 overflow-x-auto scrollbar-none">
                    {[
                      { id: 1, label: '3.1 Decisão' },
                      { id: 2, label: '3.2 Autuação & Envio' },
                      { id: 3, label: '3.3 Diligências' },
                      { id: 4, label: '3.4 Conclusão & Deliberação' }
                    ].map((sub) => {
                      const isCompleted = innerSubStep > sub.id;
                      const isActive = innerSubStep === sub.id;
                      const canClickSub = sub.id === 1 || decisao === 'sim' || activeProcessId !== undefined || (innerSubStep > 1);

                      return (
                        <button
                          key={sub.id}
                          type="button"
                          disabled={!canClickSub}
                          onClick={() => setInnerSubStep(sub.id)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-black rounded-lg transition border whitespace-nowrap cursor-pointer ${
                            isActive
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-300 font-extrabold shadow-3xs'
                              : isCompleted
                              ? 'bg-emerald-50 text-emerald-850 border-emerald-250'
                              : canClickSub
                              ? 'bg-white border-slate-200 text-slate-650 hover:bg-slate-50'
                              : 'bg-white border-slate-100 text-slate-300 cursor-not-allowed opacity-50'
                          }`}
                        >
                          <span className={`w-4 h-4 rounded-full text-[9px] font-black flex items-center justify-center border ${
                            isActive ? 'bg-indigo-600 text-white border-indigo-600' :
                            isCompleted ? 'bg-emerald-500 text-white border-emerald-500' :
                            'bg-slate-100 text-slate-500 border-slate-200'
                          }`}>
                            {isCompleted ? '✓' : sub.id}
                          </span>
                          <span>{sub.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {innerSubStep === 3 ? (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                  <div className="flex items-center justify-between mb-4">
                    <button 
                      onClick={() => setInnerSubStep(2)} 
                      className="text-xs font-bold text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer bg-none border-none p-0"
                    >
                      <ArrowLeft size={14} /> Retornar à Instrução
                    </button>
                    <span className="text-xs font-bold text-indigo-600">Diligências de Instrução</span>
                  </div>

                  <div className="bg-indigo-50/40 border border-indigo-100 rounded-2xl p-5">
                    <p className="text-[10px] font-black uppercase text-indigo-700 tracking-wider">Fase Processual</p>
                    <h4 className="text-lg font-black text-slate-900 mt-1">Diligências de Instrução</h4>
                    <p className="text-xs text-slate-500 mt-1">
                      Registe as diligências oficiais levadas a cabo pelo instrutor ou propostas pelo arguido para a recolha de provas.
                    </p>
                  </div>

                  {/* Diligências da iniciativa do instrutor */}
                  <div className="p-5 border rounded-2xl bg-white hover:bg-slate-50/50 border-slate-200 transition space-y-4">
                    <label className="flex items-start cursor-pointer select-none">
                      <input 
                        type="checkbox" 
                        className="mr-3.5 w-5 h-5 rounded border-slate-300 accent-indigo-600 shrink-0 mt-0.5 cursor-pointer" 
                        checked={diligenciasInstrutor} 
                        onChange={() => setDiligenciasInstrutor(!diligenciasInstrutor)} 
                      />
                      <div>
                        <span className="text-sm font-black text-slate-800 block">Diligências da iniciativa do instrutor</span>
                        <span className="text-xs text-slate-450 block mt-1">Inquéritos, vistorias ou requisições oficiais lavradas pelo instrutor designado.</span>
                      </div>
                    </label>

                    {diligenciasInstrutor && (
                      <div className="pl-8 pt-2 grid grid-cols-1 gap-2 border-t border-slate-100 mt-3 pt-3">
                        <div className="flex items-center gap-2">
                          <label className="text-xs font-bold text-indigo-600 bg-indigo-50/80 hover:bg-indigo-100 border border-indigo-150 px-3 py-1.5 rounded-lg cursor-pointer flex items-center gap-1.5 transition">
                            <Paperclip size={12} />
                            <span>Anexar Documento</span>
                            <input 
                              type="file" 
                              multiple 
                              onChange={(e) => handleFileAttach('dil_instrutor', e.target.files)}
                              className="hidden" 
                            />
                          </label>
                          <span className="text-[10px] font-bold text-slate-400">({anexos['dil_instrutor']?.length || 0} ficheiros)</span>
                        </div>

                        {renderFileList('dil_instrutor')}
                      </div>
                    )}
                  </div>

                  {/* Diligências sugeridas pelo arguido */}
                  <div className="p-5 border rounded-2xl bg-white hover:bg-slate-50/50 border-slate-200 transition space-y-4">
                    <label className="flex items-start cursor-pointer select-none">
                      <input 
                        type="checkbox" 
                        className="mr-3.5 w-5 h-5 rounded border-slate-300 accent-indigo-600 shrink-0 mt-0.5 cursor-pointer" 
                        checked={diligenciasArguido} 
                        onChange={() => setDiligenciasArguido(!diligenciasArguido)} 
                      />
                      <div>
                        <span className="text-sm font-black text-slate-800 block">Diligências sugeridas pelo arguido</span>
                        <span className="text-xs text-slate-450 block mt-1">Contestações, testemunhas e provas requeridas pela defesa do arguido.</span>
                      </div>
                    </label>

                    {diligenciasArguido && (
                      <div className="pl-8 pt-2 grid grid-cols-1 gap-4 border-t border-slate-100 mt-3 pt-3">
                        <div className="flex items-center gap-2">
                          <label className="text-xs font-bold text-indigo-600 bg-indigo-50/80 hover:bg-indigo-100 border border-indigo-150 px-3 py-1.5 rounded-lg cursor-pointer flex items-center gap-1.5 transition">
                            <Paperclip size={12} />
                            <span>Anexar Prova d/ Arguido</span>
                            <input 
                              type="file" 
                              multiple 
                              onChange={(e) => handleFileAttach('dil_arguido', e.target.files)}
                              className="hidden" 
                            />
                          </label>
                          <span className="text-[10px] font-bold text-slate-400">({anexos['dil_arguido']?.length || 0} ficheiros)</span>
                        </div>

                        {renderFileList('dil_arguido')}

                        {/* Sub-opções: Aceites/Não aceites pelo instrutor */}
                        <div className="bg-slate-50/60 border border-slate-150 p-4 rounded-xl space-y-4 mt-1 animate-none">
                          <p className="text-[10px] font-extrabold uppercase text-slate-500 tracking-wider">Pronúncia do Instrutor:</p>
                          
                          <div className={`grid grid-cols-1 ${decisaoRecurso === 'procedente' ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-4`}>
                            {/* Aceites pelo instrutor */}
                            <div className="p-3.5 bg-white border border-slate-200/80 rounded-xl space-y-2.5 transition-all shadow-3xs">
                              <label className="flex items-center gap-2 cursor-pointer select-none">
                                <input 
                                  type="checkbox" 
                                  className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-650 cursor-pointer"
                                  checked={diligenciasAceites}
                                  onChange={() => setDiligenciasAceites(!diligenciasAceites)}
                                />
                                <span className="text-xs font-bold text-slate-755">Aceites pelo instrutor</span>
                              </label>

                              {diligenciasAceites && (
                                <div className="pt-2 border-t border-slate-100 space-y-2">
                                  <div className="flex items-center gap-2">
                                    <label className="text-[10px] font-bold text-indigo-600 bg-indigo-50/50 hover:bg-indigo-100/80 px-2 py-1 rounded border border-indigo-150 cursor-pointer flex items-center gap-1 transition">
                                      <Paperclip size={10} />
                                      <span>Juntar Documento(s)</span>
                                      <input 
                                        type="file" 
                                        multiple 
                                        onChange={(e) => handleFileAttach('dil_aceites', e.target.files)}
                                        className="hidden" 
                                      />
                                    </label>
                                    <span className="text-[9px] font-bold text-slate-400">({anexos['dil_aceites']?.length || 0})</span>
                                  </div>

                                  {anexos['dil_aceites'] && anexos['dil_aceites'].length > 0 && (
                                    <div className="space-y-1 max-h-24 overflow-y-auto pr-1">
                                      {anexos['dil_aceites'].map((file) => (
                                        <div key={file.id} className="flex items-center justify-between p-1 bg-slate-50 rounded border border-slate-150 text-[10px] text-slate-700">
                                          <span className="font-semibold truncate max-w-[120px]" title={file.name}>{file.name}</span>
                                          <button onClick={() => handleRemoveFile('dil_aceites', file.id!)} className="text-red-500 hover:text-red-700 p-0.5 cursor-pointer">
                                            <Trash2 size={10} />
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Determinadas pela decisão do recurso */}
                            {decisaoRecurso === 'procedente' && (
                              <div className="p-3.5 bg-indigo-50/40 border border-indigo-200/80 rounded-xl space-y-2.5 transition-all shadow-3xs">
                                <label className="flex items-center gap-2 cursor-pointer select-none">
                                  <input 
                                    type="checkbox" 
                                    className="w-4.5 h-4.5 rounded border-indigo-300 accent-indigo-650 cursor-pointer"
                                    checked={diligenciasDeterminadasRecurso}
                                    onChange={() => setDiligenciasDeterminadasRecurso(!diligenciasDeterminadasRecurso)}
                                  />
                                  <span className="text-xs font-bold text-indigo-950">Determinadas pela decisão do recurso</span>
                                </label>

                                {diligenciasDeterminadasRecurso && (
                                  <div className="pt-2 border-t border-indigo-100 space-y-2">
                                    <div className="flex items-center gap-2">
                                      <label className="text-[10px] font-bold text-indigo-700 bg-indigo-100/50 hover:bg-indigo-200/80 px-2 py-1 rounded border border-indigo-250 cursor-pointer flex items-center gap-1 transition">
                                        <Paperclip size={10} />
                                        <span>Juntar Documento(s)</span>
                                        <input 
                                          type="file" 
                                          multiple 
                                          onChange={(e) => handleFileAttach('dil_determinadas_recurso', e.target.files)}
                                          className="hidden" 
                                        />
                                      </label>
                                      <span className="text-[9px] font-bold text-indigo-600">({anexos['dil_determinadas_recurso']?.length || 0})</span>
                                    </div>

                                    {anexos['dil_determinadas_recurso'] && anexos['dil_determinadas_recurso'].length > 0 && (
                                      <div className="space-y-1 max-h-24 overflow-y-auto pr-1">
                                        {anexos['dil_determinadas_recurso'].map((file) => (
                                          <div key={file.id} className="flex items-center justify-between p-1 bg-white rounded border border-indigo-150 text-[10px] text-slate-700 animate-none">
                                            <span className="font-semibold truncate max-w-[120px]" title={file.name}>{file.name}</span>
                                            <button onClick={() => handleRemoveFile('dil_determinadas_recurso', file.id!)} className="text-red-500 hover:text-red-700 p-0.5 cursor-pointer">
                                              <Trash2 size={10} />
                                            </button>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Não aceites pelo instrutor */}
                            <div className="p-3.5 bg-white border border-slate-200/80 rounded-xl space-y-2.5 transition-all shadow-3xs">
                              <label className="flex items-center gap-2 cursor-pointer select-none">
                                <input 
                                  type="checkbox" 
                                  className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-650 cursor-pointer"
                                  checked={diligenciasNaoAceites}
                                  onChange={() => setDiligenciasNaoAceites(!diligenciasNaoAceites)}
                                />
                                <span className="text-xs font-bold text-slate-755">Não aceites pelo instrutor</span>
                              </label>

                              {diligenciasNaoAceites && (
                                <div className="pt-2 border-t border-slate-100 space-y-2">
                                  <div className="flex items-center gap-2">
                                    <label className="text-[10px] font-bold text-indigo-600 bg-indigo-50/50 hover:bg-indigo-100/80 px-2 py-1 rounded border border-indigo-150 cursor-pointer flex items-center gap-1 transition">
                                      <Paperclip size={10} />
                                      <span>Juntar Documento(s)</span>
                                      <input 
                                        type="file" 
                                        multiple 
                                        onChange={(e) => handleFileAttach('dil_nao_aceites', e.target.files)}
                                        className="hidden" 
                                      />
                                    </label>
                                    <span className="text-[9px] font-bold text-slate-400">({anexos['dil_nao_aceites']?.length || 0})</span>
                                  </div>

                                  {anexos['dil_nao_aceites'] && anexos['dil_nao_aceites'].length > 0 && (
                                    <div className="space-y-1 max-h-24 overflow-y-auto pr-1">
                                      {anexos['dil_nao_aceites'].map((file) => (
                                        <div key={file.id} className="flex items-center justify-between p-1 bg-slate-50 rounded border border-slate-150 text-[10px] text-slate-700">
                                          <span className="font-semibold truncate max-w-[120px]" title={file.name}>{file.name}</span>
                                          <button onClick={() => handleRemoveFile('dil_nao_aceites', file.id!)} className="text-red-500 hover:text-red-700 p-0.5 cursor-pointer">
                                            <Trash2 size={10} />
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Se Não aceites pelo instrutor for escolhido */}
                          {diligenciasNaoAceites && (
                            <div className="mt-4 pt-3.5 border-t border-slate-200 space-y-3 bg-red-50/10 p-3 rounded-xl border border-red-100/40">
                              <p className="text-[10px] font-extrabold uppercase text-red-700 tracking-wider">Resposta do Arguido ao Indeferimento:</p>
                              
                              <div className="flex gap-4 mt-1.5">
                                <label className="flex items-center gap-2 cursor-pointer select-none">
                                  <input 
                                    type="radio" 
                                    name="recursoArguidoRadio"
                                    className="w-4.5 h-4.5 border-slate-350 accent-indigo-650 cursor-pointer"
                                    checked={recursoArguidoChoice === 'nao_recorreu'}
                                    onChange={() => setRecursoArguidoChoice('nao_recorreu')}
                                  />
                                  <span className="text-xs font-bold text-slate-700">Arguido não recorreu</span>
                                </label>

                                <label className="flex items-center gap-2 cursor-pointer select-none">
                                  <input 
                                    type="radio" 
                                    name="recursoArguidoRadio"
                                    className="w-4.5 h-4.5 border-slate-350 accent-indigo-650 cursor-pointer"
                                    checked={recursoArguidoChoice === 'recorreu'}
                                    onChange={() => setRecursoArguidoChoice('recorreu')}
                                  />
                                  <span className="text-xs font-bold text-slate-700">Arguido recorreu</span>
                                </label>
                              </div>

                              {/* Se escolheu "Arguido recorreu" */}
                              {recursoArguidoChoice === 'recorreu' && (
                                <div className="mt-3.5 pl-3.5 border-l-2 border-indigo-200 space-y-4">
                                  {/* Recurso da decisão do instrutor */}
                                  <div className="space-y-2">
                                    <label className="flex items-center gap-2.5 cursor-pointer select-none">
                                      <input 
                                        type="checkbox" 
                                        className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-650 cursor-pointer"
                                        checked={recursoDecisaoInstrutor}
                                        onChange={() => setRecursoDecisaoInstrutor(!recursoDecisaoInstrutor)}
                                      />
                                      <span className="text-[11px] font-bold text-slate-755">Recurso da decisão do instrutor</span>
                                    </label>

                                    {recursoDecisaoInstrutor && (
                                      <div className="pl-7 space-y-2">
                                        <div className="flex items-center gap-2">
                                          <label className="text-[9px] font-bold text-indigo-600 bg-indigo-50/55 hover:bg-indigo-100/85 px-2 py-0.5 rounded border border-indigo-150 cursor-pointer flex items-center gap-1 transition">
                                            <Paperclip size={9} />
                                            <span>Juntar Documento(s)</span>
                                            <input 
                                              type="file" 
                                              multiple 
                                              onChange={(e) => handleFileAttach('recurso_decisao', e.target.files)}
                                              className="hidden" 
                                            />
                                          </label>
                                          <span className="text-[9px] font-bold text-slate-400">({anexos['recurso_decisao']?.length || 0})</span>
                                        </div>

                                        {anexos['recurso_decisao'] && anexos['recurso_decisao'].length > 0 && (
                                          <div className="space-y-1 max-w-sm">
                                            {anexos['recurso_decisao'].map((file) => (
                                              <div key={file.id} className="flex items-center justify-between p-1 bg-slate-50/80 rounded border border-slate-150 text-[10px] text-slate-700">
                                                <span className="font-semibold truncate max-w-[150px]">{file.name}</span>
                                                <button onClick={() => handleRemoveFile('recurso_decisao', file.id!)} className="text-red-500 hover:text-red-700 p-0.5 cursor-pointer">
                                                  <Trash2 size={10} />
                                                </button>
                                              </div>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>

                                  {/* Decisão do recurso */}
                                  <div className="space-y-2 border-t border-slate-100 pt-3">
                                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-750">Decisão do recurso:</span>
                                    
                                    <div className="flex flex-col sm:flex-row gap-4 mt-1">
                                      <label className="flex items-center gap-2 cursor-pointer select-none">
                                        <input 
                                          type="checkbox" 
                                          className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-650 cursor-pointer"
                                          checked={decisaoRecurso === 'procedente'}
                                          onChange={() => setDecisaoRecurso(decisaoRecurso === 'procedente' ? null : 'procedente')}
                                        />
                                        <span className="text-xs font-bold text-slate-700">Procedente/Procedente parcialmente</span>
                                      </label>

                                      <label className="flex items-center gap-2 cursor-pointer select-none">
                                        <input 
                                          type="checkbox" 
                                          className="w-4.5 h-4.5 rounded border-slate-300 accent-indigo-650 cursor-pointer"
                                          checked={decisaoRecurso === 'improcedente'}
                                          onChange={() => setDecisaoRecurso(decisaoRecurso === 'improcedente' ? null : 'improcedente')}
                                        />
                                        <span className="text-xs font-bold text-slate-700">Improcedente</span>
                                      </label>
                                    </div>

                                    {decisaoRecurso !== null && (
                                      <div className="pl-2 space-y-2 pt-1">
                                        <div className="flex items-center gap-2">
                                          <label className="text-[9px] font-bold text-indigo-600 bg-indigo-50/55 hover:bg-indigo-100/85 px-2 py-0.5 rounded border border-indigo-150 cursor-pointer flex items-center gap-1 transition">
                                            <Paperclip size={9} />
                                            <span>Juntar Documento(s)</span>
                                            <input 
                                              type="file" 
                                              multiple 
                                              onChange={(e) => handleFileAttach('decisao_recurso', e.target.files)}
                                              className="hidden" 
                                            />
                                          </label>
                                          <span className="text-[9px] font-bold text-slate-400">({anexos['decisao_recurso']?.length || 0})</span>
                                        </div>

                                        {anexos['decisao_recurso'] && anexos['decisao_recurso'].length > 0 && (
                                          <div className="space-y-1 max-w-sm">
                                            {anexos['decisao_recurso'].map((file) => (
                                              <div key={file.id} className="flex items-center justify-between p-1 bg-slate-50/80 rounded border border-slate-150 text-[10px] text-slate-700">
                                                <span className="font-semibold truncate max-w-[150px]">{file.name}</span>
                                                <button onClick={() => handleRemoveFile('decisao_recurso', file.id!)} className="text-red-500 hover:text-red-700 p-0.5 cursor-pointer">
                                                  <Trash2 size={10} />
                                                </button>
                                              </div>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="pt-6 border-t border-slate-100 flex gap-4">
                    <button 
                      onClick={() => setInnerSubStep(2)} 
                      className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition cursor-pointer text-xs"
                    >
                      Anterior
                    </button>
                    <button 
                      onClick={() => setInnerSubStep(4)} 
                      className="flex-2 py-3 bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl font-bold transition flex items-center justify-center gap-1.5 cursor-pointer text-xs shadow-md"
                    >
                      <span>Seguinte (Conclusão da Instrução)</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>
                </motion.div>
              ) : innerSubStep === 4 ? (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                  <div className="flex items-center justify-between mb-4">
                    <button 
                      onClick={() => setInnerSubStep(3)} 
                      className="text-xs font-bold text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer bg-none border-none p-0"
                    >
                      <ArrowLeft size={14} /> Retornar às Diligências
                    </button>
                    <span className="text-xs font-bold text-indigo-600">Conclusão da Instrução</span>
                  </div>

                  <div className="bg-gradient-to-r from-indigo-50 to-indigo-100/50 border border-indigo-100 rounded-2xl p-5">
                    <p className="text-[10px] font-black uppercase text-indigo-700 tracking-wider">Nova Fase Processual</p>
                    <h4 className="text-lg font-black text-slate-900 mt-1">Conclusão da Instrução</h4>
                    <p className="text-xs text-slate-500 mt-1">
                      Determine as conclusões do processo administrativo no final da instrução e registe as deliberações subsequentes.
                    </p>
                  </div>

                  {/* Opção Principal de Conclusão */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                    <label className="block text-sm font-black text-slate-800">
                      Conclusão da Instrução:
                    </label>
                    <div className="flex gap-4">
                      <button 
                        type="button"
                        onClick={() => {
                          setConclusaoIndicios('nao_existem');
                        }} 
                        className={`flex-1 py-3.5 px-4 rounded-xl font-black text-sm transition border cursor-pointer ${
                          conclusaoIndicios === 'nao_existem' 
                            ? 'bg-rose-50 text-rose-800 border-rose-300 shadow-3xs' 
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        Não existem indícios
                      </button>
                      <button 
                        type="button"
                        onClick={() => {
                          setConclusaoIndicios('existem');
                        }} 
                        className={`flex-1 py-3.5 px-4 rounded-xl font-black text-sm transition border cursor-pointer ${
                          conclusaoIndicios === 'existem' 
                            ? 'bg-indigo-700 text-white border-indigo-700 shadow-md' 
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        Existem indícios
                      </button>
                    </div>
                  </div>

                  {/* Se selecionou "Existem indícios" */}
                  {conclusaoIndicios === 'existem' && (
                    <div className="p-5 border rounded-2xl bg-indigo-50/30 border-indigo-150 transition text-center space-y-2">
                      <Check className="mx-auto text-indigo-650" size={24} />
                      <p className="text-sm font-black text-slate-800">Instrução concluída com existência de indícios.</p>
                      <p className="text-xs text-slate-500">Nenhum trâmite adicional para esta ramificação. Pode gravar e avançar.</p>
                    </div>
                  )}

                  {/* Se selecionou "Não existem indícios" */}
                  {conclusaoIndicios === 'nao_existem' && (
                    <div className="space-y-4">
                      {/* Checkboxes de "Não existem indícios" */}
                      
                      {/* 1. Elaboração de relatório final */}
                      <div className="p-4 border rounded-2xl bg-white border-slate-200 transition space-y-3">
                        <label className="flex items-start cursor-pointer select-none">
                          <input 
                            type="checkbox" 
                            className="mr-3 w-4.5 h-4.5 rounded border-slate-350 accent-indigo-650 shrink-0 mt-0.5 cursor-pointer" 
                            checked={relatorioFinal} 
                            onChange={() => setRelatorioFinal(!relatorioFinal)} 
                          />
                          <div>
                            <span className="text-xs font-black text-slate-800 block">Elaboração de relatório final a ser remetido ao CSMJ - 10 dias</span>
                          </div>
                        </label>
                        {relatorioFinal && (
                          <div className="pl-7 pt-2 border-t border-slate-100">
                            <label className="text-[10px] font-bold text-indigo-600 bg-indigo-50/50 hover:bg-indigo-100 px-2 py-1 rounded border border-indigo-150 cursor-pointer inline-flex items-center gap-1">
                              <Paperclip size={11} />
                              <span>Anexar Relatório</span>
                              <input 
                                type="file" 
                                multiple 
                                onChange={(e) => handleFileAttach('conclusao_relatorio', e.target.files)}
                                className="hidden" 
                              />
                            </label>
                            {renderFileList('conclusao_relatorio')}
                          </div>
                        )}
                      </div>

                      {/* 2. Apresentação do relatório ao Departamento Legal */}
                      <div className="p-4 border rounded-2xl bg-white border-slate-200 transition space-y-3">
                        <label className="flex items-start cursor-pointer select-none">
                          <input 
                            type="checkbox" 
                            className="mr-3 w-4.5 h-4.5 rounded border-slate-350 accent-indigo-650 shrink-0 mt-0.5 cursor-pointer" 
                            checked={apresentacaoDL} 
                            onChange={() => setApresentacaoDL(!apresentacaoDL)} 
                          />
                          <div>
                            <span className="text-xs font-black text-slate-800 block">Apresentação do relatório ao Departamento Legal que analisa toda a documentação do processo</span>
                          </div>
                        </label>

                        {apresentacaoDL && (
                          <div className="pl-7 pt-2 border-t border-slate-100 space-y-4">
                            <label className="text-[10px] font-bold text-indigo-600 bg-indigo-50/55 hover:bg-indigo-100 px-2 py-1 rounded border border-indigo-150 cursor-pointer inline-flex items-center gap-1">
                              <Paperclip size={11} />
                              <span>Anexar Apresentação/Parecer</span>
                              <input 
                                type="file" 
                                multiple 
                                onChange={(e) => handleFileAttach('conclusao_apresentacao_dl', e.target.files)}
                                className="hidden" 
                              />
                            </label>
                            {renderFileList('conclusao_apresentacao_dl')}

                            {/* Dynamic DL Cycles */}
                            <div className="space-y-4 pt-2">
                              {dlCycles.map((cycle, idx) => (
                                <div key={`dl-cycle-${cycle.id || 'new'}-${idx}`} className="p-4 border border-slate-200 rounded-2xl bg-slate-50/30 space-y-3.5 transition animate-none">
                                  <div className="flex items-center justify-between">
                                    <p className="text-[11px] font-black uppercase text-indigo-700 tracking-wider">
                                      Avaliação do Departamento Legal {dlCycles.length > 1 ? `#${idx + 1}` : ''}
                                    </p>
                                    {idx > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const updated = [...dlCycles];
                                          updated.splice(idx);
                                          setDlCycles(updated);
                                        }}
                                        className="text-[10px] font-black text-rose-600 hover:text-rose-800 shrink-0 cursor-pointer"
                                      >
                                        Remover Ciclo
                                      </button>
                                    )}
                                  </div>

                                  <div className="bg-white p-4 border border-slate-150 rounded-xl space-y-3 shadow-3xs">
                                    <p className="text-[10px] font-extrabold uppercase text-slate-500 tracking-wider">Pronúncia do Departamento Legal:</p>
                                    <div className="flex gap-4">
                                      <label className="flex items-center gap-2 cursor-pointer select-none">
                                        <input 
                                          type="radio" 
                                          name={`dlInconsistenciasRadio_${cycle.id}`}
                                          className="w-4 h-4 border-slate-350 accent-indigo-650 cursor-pointer"
                                          checked={cycle.inconsistencias === 'deteta'}
                                          onChange={() => {
                                            const updated = [...dlCycles];
                                            updated[idx].inconsistencias = 'deteta';
                                            setDlCycles(updated);
                                          }}
                                        />
                                        <span className="text-xs font-black text-slate-700">Deteta inconsistências/erros</span>
                                      </label>

                                      <label className="flex items-center gap-2 cursor-pointer select-none">
                                        <input 
                                          type="radio" 
                                          name={`dlInconsistenciasRadio_${cycle.id}`}
                                          className="w-4 h-4 border-slate-350 accent-indigo-650 cursor-pointer"
                                          checked={cycle.inconsistencias === 'nao_deteta'}
                                          onChange={() => {
                                            const updated = [...dlCycles];
                                            updated[idx].inconsistencias = 'nao_deteta';
                                            updated[idx].remessaPlenario = false;
                                            updated[idx].decideDevolucao = false;
                                            updated[idx].devolucaoInstrutor = false;
                                            updated[idx].sanaInconsistencia = false;
                                            // Truncate any cycles after this since it cleared
                                            updated.splice(idx + 1);
                                            setDlCycles(updated);
                                          }}
                                        />
                                        <span className="text-xs font-black text-slate-700">Não deteta inconsistências/erros</span>
                                      </label>
                                    </div>
                                  </div>

                                  {/* CASO A: Deteta inconsistências/erros (4 checkboxes) */}
                                  {cycle.inconsistencias === 'deteta' && (
                                    <div className="space-y-3 p-4 bg-red-50/10 border border-slate-200 rounded-xl">
                                      <p className="text-[10px] font-extrabold uppercase text-rose-700 tracking-wider">Trâmites de Inconsistência:</p>
                                      
                                      <div className="space-y-3">
                                        {[
                                          { label: 'Remessa ao Plenário/Comissão Permanente para decisão', key: 'remessaPlenario', fileKey: `dl_remessa_plenario_${cycle.id}` },
                                          { label: 'Decide a devolução ao instrutor para sanação', key: 'decideDevolucao', fileKey: `dl_decide_devolucao_${cycle.id}` },
                                          { label: 'Devolução ao instrutor', key: 'devolucaoInstrutor', fileKey: `dl_devolucao_instrutor_${cycle.id}` },
                                          { label: 'Instrutor sana inconsistência/erro', key: 'sanaInconsistencia', fileKey: `dl_sana_inconsistencia_${cycle.id}` },
                                        ].map((tr) => {
                                          const trIsChecked = cycle[tr.key as keyof typeof cycle] as boolean;
                                          return (
                                            <div key={tr.key} className="space-y-2">
                                              <label className="flex items-center gap-2 cursor-pointer select-none">
                                                <input 
                                                  type="checkbox"
                                                  className="w-4 h-4 rounded border-slate-350 accent-rose-600 cursor-pointer"
                                                  checked={trIsChecked}
                                                  onChange={(e) => {
                                                    const val = e.target.checked;
                                                    const updated = [...dlCycles];
                                                    (updated[idx] as any)[tr.key] = val;

                                                    if (tr.key === 'sanaInconsistencia') {
                                                      if (val) {
                                                        // Automatically add a new cycle if on last cycle
                                                        if (idx === dlCycles.length - 1) {
                                                          updated.push({
                                                            id: `cycle_${Date.now()}`,
                                                            inconsistencias: null,
                                                            remessaPlenario: false,
                                                            decideDevolucao: false,
                                                            devolucaoInstrutor: false,
                                                            sanaInconsistencia: false,
                                                          });
                                                        }
                                                      } else {
                                                        // Truncate any future cycles
                                                        updated.splice(idx + 1);
                                                      }
                                                    }
                                                    setDlCycles(updated);
                                                  }}
                                                />
                                                <span className="text-xs text-slate-705 font-semibold">{tr.label}</span>
                                              </label>
                                              
                                              {trIsChecked && (
                                                <div className="pl-6">
                                                  <label className="text-[9px] font-bold text-slate-600 bg-white hover:bg-slate-50 px-2 py-0.5 rounded border border-slate-200 cursor-pointer inline-flex items-center gap-0.5 shadow-3xs">
                                                    <Paperclip size={9} />
                                                    <span>Juntar Peça</span>
                                                    <input 
                                                      type="file" 
                                                      multiple 
                                                      onChange={(e) => handleFileAttach(tr.fileKey, e.target.files)}
                                                      className="hidden" 
                                                    />
                                                  </label>
                                                  {renderFileList(tr.fileKey)}
                                                </div>
                                              )}
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>

                            {/* MOSTRAR FASE SEGUINTE SE o último ciclo concluído for 'Não deteta' */}
                            {dlCycles[dlCycles.length - 1]?.inconsistencias === 'nao_deteta' && (
                              <div className="mt-4 pt-4 border-t border-slate-200 space-y-3 bg-indigo-50/15 p-4 rounded-xl border border-indigo-100/60 transition animate-none">
                                <p className="text-[10px] font-extrabold uppercase text-indigo-700 tracking-wider font-sans">Fase Seguinte à Conclusão:</p>
                                
                                <div className="space-y-3">
                                  {/* Checkbox 1: Elabora parecer... */}
                                  <div className="space-y-2">
                                    <label className="flex items-center gap-2 cursor-pointer select-none">
                                      <input 
                                        type="checkbox"
                                        className="w-4 h-4 rounded border-slate-350 accent-indigo-650 cursor-pointer"
                                        checked={faseSeguinteParecer}
                                        onChange={(e) => setFaseSeguinteParecer(e.target.checked)}
                                      />
                                      <span className="text-xs text-slate-700 font-semibold">Elabora parecer que é remetido à Secretaria-Geral</span>
                                    </label>
                                    {faseSeguinteParecer && (
                                      <div className="pl-6">
                                        <label className="text-[9px] font-bold text-indigo-600 bg-white hover:bg-indigo-50 px-2 py-0.5 rounded border border-indigo-150 cursor-pointer inline-flex items-center gap-0.5 shadow-3xs">
                                          <Paperclip size={9} />
                                          <span>Anexar Parecer</span>
                                          <input 
                                            type="file" 
                                            multiple 
                                            onChange={(e) => handleFileAttach('fase_parecer', e.target.files)}
                                            className="hidden" 
                                          />
                                        </label>
                                        {renderFileList('fase_parecer')}
                                      </div>
                                    )}
                                  </div>

                                  {/* Checkbox 2: Secretaria-Geral envia... */}
                                  <div className="space-y-2">
                                    <label className="flex items-center gap-2 cursor-pointer select-none">
                                      <input 
                                        type="checkbox"
                                        className="w-4 h-4 rounded border-slate-350 accent-indigo-650 cursor-pointer"
                                        checked={faseSeguinteEnvioPres}
                                        onChange={(e) => setFaseSeguinteEnvioPres(e.target.checked)}
                                      />
                                      <span className="text-xs text-slate-700 font-semibold">Secretaria-Geral envia ao Presidente do CSMJ</span>
                                    </label>
                                    {faseSeguinteEnvioPres && (
                                      <div className="pl-6">
                                        <label className="text-[9px] font-bold text-indigo-600 bg-white hover:bg-indigo-50 px-2 py-0.5 rounded border border-indigo-150 cursor-pointer inline-flex items-center gap-0.5 shadow-3xs">
                                          <Paperclip size={9} />
                                          <span>Anexar Envio</span>
                                          <input 
                                            type="file" 
                                            multiple 
                                            onChange={(e) => handleFileAttach('fase_envio_pres', e.target.files)}
                                            className="hidden" 
                                          />
                                        </label>
                                        {renderFileList('fase_envio_pres')}
                                      </div>
                                    )}
                                  </div>

                                  {/* Checkbox 3: Convocação do Plenário... */}
                                  <div className="space-y-2">
                                    <label className="flex items-center gap-2 cursor-pointer select-none">
                                      <input 
                                        type="checkbox"
                                        className="w-4 h-4 rounded border-slate-350 accent-indigo-650 cursor-pointer"
                                        checked={faseSeguinteConvocacao}
                                        onChange={(e) => setFaseSeguinteConvocacao(e.target.checked)}
                                      />
                                      <span className="text-xs text-slate-700 font-semibold">Convocação do Plenário/Comissão Permanente para decisão - 12 meses</span>
                                    </label>
                                    {faseSeguinteConvocacao && (
                                      <div className="pl-6 space-y-3 pt-1">
                                        <label className="text-[9px] font-bold text-indigo-600 bg-white hover:bg-indigo-50 px-2 py-0.5 rounded border border-indigo-150 cursor-pointer inline-flex items-center gap-0.5 shadow-3xs">
                                          <Paperclip size={9} />
                                          <span>Anexar Convocatória</span>
                                          <input 
                                            type="file" 
                                            multiple 
                                            onChange={(e) => handleFileAttach('fase_convocacao', e.target.files)}
                                            className="hidden" 
                                          />
                                        </label>
                                        {renderFileList('fase_convocacao')}

                                        {/* Sub-opções de Convocação */}
                                        <div className="bg-white p-3 border border-slate-200 rounded-lg space-y-2.5 shadow-3xs max-w-md animate-none">
                                          <p className="text-[10px] font-extrabold uppercase text-indigo-700 tracking-wider">Decisão da Convocação:</p>
                                          <div className="flex gap-3">
                                            <label className="flex items-center gap-1.5 cursor-pointer select-none">
                                              <input 
                                                type="radio" 
                                                name="convocaoDecisaoRadio"
                                                className="w-4 h-4 accent-indigo-650 cursor-pointer"
                                                checked={convocaoDecisao === 'sancoes'}
                                                onChange={() => setConvocaoDecisao('sancoes')}
                                              />
                                              <span className="text-xs font-semibold text-slate-755">Aplicação de sanções</span>
                                            </label>

                                            <label className="flex items-center gap-1.5 cursor-pointer select-none">
                                              <input 
                                                type="radio" 
                                                name="convocaoDecisaoRadio"
                                                className="w-4 h-4 accent-indigo-650 cursor-pointer"
                                                checked={convocaoDecisao === 'arquivamento'}
                                                onChange={() => setConvocaoDecisao('arquivamento')}
                                              />
                                              <span className="text-xs font-semibold text-slate-755">Arquivamento</span>
                                            </label>
                                          </div>

                                          {convocaoDecisao === 'sancoes' && (
                                            <div className="pt-2 border-t border-slate-150 space-y-2">
                                              <p className="text-[10px] font-extrabold uppercase text-indigo-750 tracking-wider">Selecione as Sanções Aplicadas (com checkbox):</p>
                                              <div className="grid grid-cols-1 gap-1.5 pt-1.5 max-h-48 overflow-y-auto">
                                                {[
                                                  { id: 'advertencia', label: 'Advertência' },
                                                  { id: 'repreensao_registada', label: 'Repreensão Registada' },
                                                  { id: 'multa', label: 'Multa' },
                                                  { id: 'despromocao', label: 'Despromoção' },
                                                  { id: 'transferencia_compulsiva', label: 'Transferência Compulsiva' },
                                                  { id: 'inactividade', label: 'Inactividade' },
                                                  { id: 'aposentacao_compulsiva', label: 'Aposentação Compulsiva' },
                                                  { id: 'demissao', label: 'Demissão' },
                                                  { id: 'expulsao', label: 'Expulsão' },
                                                ].map((sancao) => {
                                                  const isChecked = sancoesAplicadas.includes(sancao.id);
                                                  return (
                                                    <label key={sancao.id} className="flex items-center gap-2 cursor-pointer select-none py-0.5 hover:bg-slate-50 rounded px-1 transition">
                                                      <input
                                                        type="checkbox"
                                                        checked={isChecked}
                                                        onChange={() => {
                                                          if (isChecked) {
                                                            setSancoesAplicadas(sancoesAplicadas.filter(x => x !== sancao.id));
                                                          } else {
                                                            setSancoesAplicadas([...sancoesAplicadas, sancao.id]);
                                                          }
                                                        }}
                                                        className="w-4 h-4 accent-indigo-650 rounded cursor-pointer"
                                                      />
                                                      <span className="text-xs text-slate-700 font-semibold">{sancao.label}</span>
                                                    </label>
                                                  );
                                                })}
                                              </div>
                                            </div>
                                          )}

                                          {convocaoDecisao && (
                                            <div className="pt-2 border-t border-slate-100">
                                              <label className="text-[9px] font-bold text-indigo-600 bg-indigo-50/50 hover:bg-indigo-100 px-1.5 py-0.5 rounded border border-indigo-150 cursor-pointer inline-flex items-center gap-0.5 shadow-3xs">
                                                <Paperclip size={8} />
                                                <span>Anexar Ata/Decisão</span>
                                                <input 
                                                  type="file" 
                                                  multiple 
                                                  onChange={(e) => handleFileAttach('convocao_decisao', e.target.files)}
                                                  className="hidden" 
                                                />
                                              </label>
                                              {renderFileList('convocao_decisao')}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            )}

                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="pt-6 border-t border-slate-100 flex gap-4">
                    <button 
                      onClick={() => setInnerSubStep(3)} 
                      className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition cursor-pointer text-xs"
                    >
                      Anterior
                    </button>
                    <button 
                      onClick={() => handleSaveProgress(true)} 
                      className="flex-2 py-3 bg-indigo-700 text-white rounded-xl font-bold shadow-lg hover:bg-indigo-800 transition flex items-center justify-center gap-1.5 cursor-pointer text-xs"
                    >
                      <Check size={14} />
                      Finalizar e Sair
                    </button>
                  </div>
                </motion.div>
              ) : isMediocreFlow ? (
                /* Sub-flow: Inspeção judicial - Classificação final de medíocre */
                <div className="space-y-6">
                  {renderMediocreFlow()}
                </div>
              ) : facto.tipo === 'Inspeção judicial' && facto.detalhe === 'Inspetor judicial deteta ou lhe é comunicado' ? (
                /* Sub-flow: Inspeção judicial - Detetado pelo Inspetor */
                <div className="space-y-6">
                  {renderInspecaoFlow()}
                </div>
              ) : facto.tipo === 'Conhecimento direto do CSMJ' ? (
                /* Sub-flow: Conhecimento direto do CSMJ */
                <div className="space-y-6">
                  {renderCsmjFlow()}
                </div>
              ) : facto.tipo === 'Participação espontânea' ? (
                /* Sub-flow: Participação espontânea */
                <div className="space-y-6">
                  {renderParticipacaoFlow()}
                </div>
              ) : (
                /* Sub-flow: Conhecimento direto, Classe Medíocre, Participação Espontânea, etc. */
                <div className="space-y-6">
                  {innerSubStep === 1 ? (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                      <div className="p-4 bg-slate-50 border border-slate-150 rounded-2xl">
                        <p className="text-xs font-extrabold text-slate-400 uppercase tracking-widest">Facto de abertura</p>
                        <p className="text-sm font-black text-indigo-950 mt-1">
                          Via: <span className="font-bold text-slate-700">{facto.tipo}</span> ({facto.detalhe})
                        </p>
                      </div>

                      <div className="bg-white border border-slate-200 rounded-2xl p-6">
                        <label className="block text-sm font-black text-slate-800 mb-4">
                          Decisão de Instauração de Processo Disciplinar pelo Plenário?
                        </label>
                        
                        <div className="flex gap-4">
                          <button 
                            onClick={() => {
                              setDecisao('sim');
                              setArquivado(false);
                            }} 
                            className={`flex-1 py-3.5 px-4 rounded-xl font-black text-sm transition border ${
                              decisao === 'sim' 
                                ? 'bg-indigo-700 text-white border-indigo-700 shadow-md' 
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            Sim (Instaurar)
                          </button>
                          <button 
                            onClick={() => {
                              setDecisao('nao');
                              setArquivado(true);
                            }} 
                            className={`flex-1 py-3.5 px-4 rounded-xl font-black text-sm transition border ${
                              decisao === 'nao' 
                                ? 'bg-red-650 text-white border-red-655 shadow-md' 
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            Não (Arquivar)
                          </button>
                        </div>

                        {decisao === 'sim' && (
                          <button 
                            onClick={() => setInnerSubStep(2)} 
                            className="w-full mt-6 bg-indigo-700 text-white py-4 rounded-xl font-black shadow-md hover:bg-indigo-800 transition flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <span>Seguinte</span>
                            <ArrowRight size={16} />
                          </button>
                        )}
                      </div>
                    </motion.div>
                  ) : (
                    /* Phase 2: Instruction checklist */
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                      <div className="flex items-center justify-between mb-4">
                        <button 
                          onClick={() => setInnerSubStep(1)} 
                          className="text-xs font-bold text-slate-500 hover:text-slate-800 flex items-center gap-1"
                        >
                          <ArrowLeft size={14} /> Retornar à Decisão
                        </button>
                        <span className="text-xs font-bold text-slate-400">Instrução pré-fase</span>
                      </div>

                      {[
                        { label: 'Remetido para Departamento Legal para autuação', key: 'i1' },
                        { label: 'Enviado para instrutor', key: 'i2' },
                        { label: 'Instrutor comunica ao CSMJ e ao arguido que recebeu o processo (Início da instrução)', key: 'i3' },
                      ].map((fase) => {
                        const checked = instrucaoFases[fase.key as keyof typeof instrucaoFases] || false;
                        return (
                          <div key={fase.key} className="p-4 border rounded-2xl bg-white hover:bg-slate-50 border-slate-200 transition space-y-3">
                            <label className="flex items-start cursor-pointer select-none">
                              <input 
                                type="checkbox" 
                                className="mr-3.5 w-5 h-5 rounded border-slate-300 accent-indigo-600 shrink-0 mt-0.5 cursor-pointer" 
                                checked={checked} 
                                onChange={() => {
                                  handleCheckboxToggle(fase.key, checked, (nextVal) => {
                                    setInstrucaoFases(prev => ({ ...prev, [fase.key]: nextVal }));
                                  });
                                }} 
                              />
                              <span className="text-sm font-black text-slate-800 block mt-0.5">{fase.label}</span>
                            </label>

                            {renderDateAndFileList(fase.key, checked)}
                          </div>
                        );
                      })}

                      {instrucaoFases.i1 && instrucaoFases.i2 && instrucaoFases.i3 && (
                        <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="mt-8 p-6 bg-green-50 rounded-2xl border border-green-200 text-center">
                          {!iniciarInstrucao ? (
                            <>
                              <p className="text-4xl font-black text-slate-800">Fase da instrução</p>
                              <p className="text-xs text-slate-500 font-semibold mt-1">Todos os requisitos administrativos foram preenchidos.</p>
                              <button 
                                onClick={() => setIniciarInstrucao(true)} 
                                className="mt-6 px-10 py-4 bg-indigo-700 text-white rounded-xl font-extrabold shadow-md hover:bg-indigo-800 transition transform active:scale-95 cursor-pointer"
                              >
                                Iniciar
                              </button>
                            </>
                          ) : (
                            <div className="py-4">
                              <Check className="mx-auto text-green-600 mb-2" size={32} />
                              <p className="text-2xl font-black text-green-950">Fase de Instrução Iniciada</p>
                              <p className="text-xs text-green-800 font-medium mt-1">O processo foi despachado ao instrutor para inquirições e parecer legal.</p>
                              <div className="mt-6 flex flex-wrap justify-center gap-3">
                                <button 
                                  onClick={() => setInnerSubStep(3)} 
                                  className="bg-indigo-700 hover:bg-indigo-800 text-white py-3 px-8 rounded-xl font-black shadow-md transition transform active:scale-95 cursor-pointer text-xs"
                                >
                                  Continuar
                                </button>
                                <button 
                                  onClick={() => handleSaveProgress(true)} 
                                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 py-3 px-6 rounded-xl font-bold transition cursor-pointer text-xs"
                                >
                                  Gravar e Sair
                                </button>
                              </div>
                            </div>
                          )}
                        </motion.div>
                      )}
                    </motion.div>
                  )}
                </div>
              )}
                </div>
              )}

              <div className="pt-6 mt-8 border-t border-slate-100 flex gap-4">
                <button 
                  onClick={() => {
                    if (innerSubStep === 3) {
                      setInnerSubStep(2);
                    } else if (innerSubStep === 2) {
                      setInnerSubStep(1);
                    } else {
                      setStep(2);
                    }
                  }} 
                  className="w-full py-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition flex items-center justify-center gap-1 cursor-pointer"
                >
                  <ArrowLeft size={16} />
                  Voltar
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
          </>
        )}
      </div>

      {/* Floating Save and Exit Button with minimize option to not cover content */}
      <div id="floating-save-exit-container" className="fixed bottom-6 right-6 md:bottom-8 md:right-8 z-50 flex items-center gap-2">
        <AnimatePresence mode="wait">
          {floatingMinimized ? (
            <motion.div
              key="minimized"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className="flex items-center gap-1.5"
            >
              {/* Main small save button */}
              <button
                id="btn-floating-save-exit-minimized"
                type="button"
                onClick={() => handleSaveProgress(true)}
                title="Gravar e Sair (Minimizado)"
                className="w-12 h-12 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full flex items-center justify-center shadow-2xl hover:shadow-indigo-500/20 transition-all border border-indigo-500 transform hover:scale-105 active:scale-95 cursor-pointer"
              >
                <Save size={18} />
              </button>
              
              {/* Expand button */}
              <button
                id="btn-floating-expand"
                type="button"
                onClick={() => setFloatingMinimized(false)}
                title="Expandir botão de Gravar"
                className="w-6 h-6 bg-slate-800/90 hover:bg-slate-900 text-slate-300 hover:text-white rounded-full flex items-center justify-center shadow-md transition-all cursor-pointer"
              >
                <Plus size={12} />
              </button>
            </motion.div>
          ) : (
            <motion.div
              key="expanded"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="flex items-center bg-indigo-600 rounded-full shadow-2xl border border-indigo-500 overflow-hidden pr-2 py-1 pl-1"
            >
              {/* Main button */}
              <button
                id="btn-floating-save-exit-expanded"
                type="button"
                onClick={() => handleSaveProgress(true)}
                className="flex items-center gap-2 px-4 py-2 text-white font-black text-xs sm:text-sm hover:bg-indigo-750 rounded-full transition-all transform active:scale-95 cursor-pointer"
              >
                <Save size={16} className="text-indigo-200" />
                <span>Gravar e Sair</span>
              </button>
              
              {/* Minimize toggle */}
              <button
                id="btn-floating-minimize"
                type="button"
                onClick={() => setFloatingMinimized(true)}
                title="Minimizar botão (Evitar tapar conteúdo)"
                className="w-7 h-7 hover:bg-indigo-700/80 text-indigo-200 hover:text-white rounded-full flex items-center justify-center transition-all cursor-pointer"
              >
                <X size={12} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
