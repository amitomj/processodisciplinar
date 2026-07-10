import React, { useState, useEffect } from 'react';
import { jsPDF } from 'jspdf';
import { db, Processo, Arguido, Instrutor, Juiz, ProcessoNota } from './db';
import Wizard from './components/Wizard';
import ProcessTimeline from './components/ProcessTimeline';
import NotesModal from './components/NotesModal';
import { 
  FolderClosed, 
  Search, 
  Plus, 
  ListOrdered, 
  Trash2, 
  Calendar, 
  Scale, 
  UserPlus, 
  CheckCircle,
  FileText,
  AlertCircle,
  BookOpen,
  ArrowRight,
  ShieldCheck,
  Building,
  Hash,
  Users,
  UserCheck,
  Phone,
  Mail,
  Pencil,
  RefreshCw,
  Download,
  BarChart3,
  PieChart,
  TrendingUp,
  Clock,
  ArrowUpRight,
  Share2,
  MessageSquare,
  Bell,
  BellOff,
  ArrowDownRight,
  FileSpreadsheet,
  X,
  Hourglass,
  Info,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Eye,
  Play
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

const actNames: Record<string, string> = {
  // Mediocre specific
  'm1': 'Relatório ao Diretor SCAI',
  'm2': 'Comunicação ao Inspetor-Geral',
  'm3': 'Remessa para o CSMJ',
  'm4': 'Presidente convoca Plenário (Inquérito)',
  'decisaoInquerito': 'Deliberação de Instauração de Inquérito',
  'm5': 'Condução do Inquérito',
  'm6': 'Presidente CSMJ toma conhecimento',
  'm7': 'Presidente convoca Plenário (Proc. Disciplinar)',
  'decisaoDisciplinar': 'Deliberação de Proc. Disciplinar',
  'm8': 'Instauração de Proc. Disciplinar (Despacho)',
  'm9': 'Envio para Dep. Legal para Autuação',
  'm10': 'Distribuição do processo ao Instrutor',
  'm11': 'Comunicação de Receção pelo Instrutor (Início)',

  // General / Other steps
  'p1': 'Reporte / Participação Inicial',
  'p2': 'Remessa para Secção Competente',
  'p3': 'Distribuição ao Relator',
  'p4': 'Parecer do Relator',
  'p5': 'Presidente convoca Plenário',
  'p6': 'Instauração de Proc. Disciplinar (Despacho)',
  'decisaoParticipacao': 'Deliberação de Proc. Disciplinar',

  'c1': 'Presidente convoca Plenário (Classificação)',
  'c2': 'Deliberação de Classificação / Inquérito',
  'c3': 'Instauração de Proc. Disciplinar (Despacho)',
  'decisaoCsmj': 'Deliberação de Proc. Disciplinar',

  'f1': 'Auto de Notificação da Classificação',
  'f2': 'Apresentação de Reclamação pelo Arguido',
  'f2_1': 'Remessa de Reclamação ao Inspetor do Processo',
  'f3': 'Parecer de Reclamação pelo Inspetor',
  'f4': 'Instauração de Proc. Disciplinar (Despacho)',
  'decisaoInspecao': 'Deliberação de Proc. Disciplinar',

  // Instruction phases
  'i1': 'Remessa ao Dep. Legal para Autuação',
  'i2': 'Distribuição do processo ao Instrutor',
  'i3': 'Comunicação de Receção pelo Instrutor (Início)',

  // Diligências
  'dil_instrutor': 'Diligências do Instrutor',
  'dil_arguido': 'Diligências do Arguido',
  'dil_aceites': 'Diligências de Defesa Aceites',
  'dil_nao_aceites': 'Diligências de Defesa Recusadas',
  'recursoArguidoChoice': 'Recurso de Despacho de Diligências',
  'recurso_argu_instrutor': 'Remessa de Recurso ao Instrutor',
  'decisaoRecurso': 'Decisão do Recurso de Diligências',
  'dil_prov_recurso': 'Diligências Determinadas por Provimento',

  // Conclusão
  'conclusaoIndicios': 'Conclusão de Indícios (Instrutor)',
  'acusao_elaboracao': 'Elaboração do Artigo de Acusação',
  'acusao_enviada': 'Envio de Acusação para Notificação',
  'acusao_conser': 'Notificação para Constituir Defesa',
  'acusao_defesa_doc': 'Apresentação de Defesa Escrita',
  'acusao_relatorio_final_doc': 'Relatório Final do Instrutor (Com Acusação)',
  'acusao_apresentacao_dl_doc': 'Apresentação ao Dep. Legal (Com Acusação)',
  'relatorio_final': 'Relatório Final de Instrução (Sem Acusação)',
  'apres_dep_legal': 'Apresentação ao Dep. Legal',
  'dl_remessa_plenario_doc': 'Remessa do Parecer ao Plenário',
  'dl_decide_devolucao_doc': 'Decisão de Devolução do Parecer',
  'dl_devolucao_instrutor_doc': 'Devolução Efetiva ao Instrutor',
  'dl_sana_inconsistencia_doc': 'Saneamento de Inconsistências',

  // Final phase
  'fase_parecer': 'Elaboração de Parecer do CSMJ',
  'fase_envio_pres': 'Envio de Parecer ao Presidente',
  'fase_convocacao': 'Convocação do Plenário Final',
  'convocaoDecisao': 'Deliberação / Decisão Final do Plenário',
  'deliberacao_final_ata': 'Lavratura de Ata de Deliberação',
  'fase_comunicacao_arguido_doc': 'Comunicação Final ao Arguido'
};

function recalculateProcessProgress(p: Processo): Processo {
  const updated = { ...p };
  
  const n1Completed = !!(p.numeroProcesso?.trim() && p.nomeArguido?.trim());
  const n2Completed = !!(p.tipoFacto && (p.tipoFacto === 'Conhecimento direto do CSMJ' || p.detalheFacto));
  
  if (!n1Completed) {
    updated.step = 1;
    updated.innerSubStep = 1;
    return updated;
  }
  
  if (!n2Completed) {
    updated.step = 2;
    updated.innerSubStep = 1;
    return updated;
  }
  
  // If we reach here, Step 1 and Step 2 are completed, so Step is 3
  updated.step = 3;
  
  // Now let's calculate innerSubStep for Step 3
  // 1. Decisão de Instauração (subStep 1)
  // If no decision is made yet
  if (!p.decisao && !p.decisaoInspecao && !p.decisaoCsmj && !p.decisaoParticipacao && !p.decisaoInquerito) {
    updated.innerSubStep = 1;
    return updated;
  }
  
  // 2. Instrução pré-fase / Nomeação de instrutor (subStep 2)
  // If decision is 'sim' or 'instrucao', but instruction has not started or instructor is not nominated
  // Or if we haven't checked the pre-instruction checklist completely (i1, i2, i3)
  const needsInstruction = p.decisao === 'sim' || p.decisao === 'instrucao' || p.decisaoInspecao === 'sim' || p.decisaoCsmj === 'sim' || p.decisaoParticipacao === 'sim' || p.iniciarInstrucao;
  if (needsInstruction) {
    const iCompleted = p.instrucaoFases?.i1 && p.instrucaoFases?.i2 && p.instrucaoFases?.i3;
    if (!iCompleted) {
      updated.innerSubStep = 2;
      return updated;
    }
    
    // 3. Diligências de Instrução (subStep 3)
    // If instruction checklist is completed, but conclusao is not set yet
    if (!p.conclusaoIndicios && !p.relatorioFinal) {
      updated.innerSubStep = 3;
      return updated;
    }
  }
  
  // 4. Conclusão da Instrução and onwards (subStep 4)
  updated.innerSubStep = 4;
  return updated;
}

export function getProcessStatus(p: Processo) {
  // Capítulo IV: Revisão
  if (p.revisaoAtiva) {
    const hasReviewDecision = !!p.revisaoCsmjDelibera;
    const hasReviewCommunication = !!p.revisaoComunicacaoArguido;
    const isReviewArchived = !!p.revisaoArquivada;
    
    if ((hasReviewDecision && hasReviewCommunication) || isReviewArchived) {
      return { value: 'findo', label: 'Findo', bg: 'bg-slate-100 text-slate-800 border-slate-300' };
    }
    return { value: 'revisao', label: 'Fase de revisão', bg: 'bg-purple-100 text-purple-800 border-purple-200' };
  }

  // Check if we are in Capítulo III: Fase da Decisão
  const isCapitulo3 = p.conclusaoIndicios || p.faseSeguinteEnvioPres || p.faseSeguinteConvocacao || p.convocaoDecisao || p.comunicacaoArguido || p.arquivado;

  if (p.comunicacaoArguido || p.arquivado) {
    return { value: 'findo', label: 'Findo', bg: 'bg-slate-100 text-slate-800 border-slate-300' };
  }

  if (isCapitulo3) {
    return { value: 'decisao', label: 'Fase da decisão', bg: 'bg-blue-100 text-blue-800 border-blue-200' };
  }

  // Capítulo II: Fase de Instrução
  if (p.iniciarInstrucao) {
    return { value: 'instrucao', label: 'Fase de instrução', bg: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
  }

  // Capítulo I: Fase de autuação
  return { value: 'autuacao', label: 'Fase de autuação', bg: 'bg-amber-100 text-amber-800 border-amber-200' };
}

export function getLastActionDate(p: Processo): Date {
  let maxTime = 0;
  
  if (p.datasAtos) {
    Object.values(p.datasAtos).forEach((dateStr) => {
      if (dateStr) {
        const t = new Date(dateStr as string).getTime();
        if (!isNaN(t) && t > maxTime) {
          maxTime = t;
        }
      }
    });
  }
  
  if (p.dataProcesso) {
    const t = new Date(p.dataProcesso).getTime();
    if (!isNaN(t) && t > maxTime) {
      maxTime = t;
    }
  }
  
  if (maxTime === 0) {
    return new Date(p.updatedAt);
  }
  
  return new Date(maxTime);
}

export function getProcessAlarmState(p: Processo): { isAlarmed: boolean; reason: string; nextAlarmDate?: string } {
  const statusObj = getProcessStatus(p);
  if (p.arquivado || statusObj.value === 'findo') {
    return { isAlarmed: false, reason: 'Processo arquivado ou finalizado' };
  }

  const today = new Date();
  const todayMs = today.getTime();
  const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

  // Case 1: Specific custom alarm date is set
  if (p.alarmCustomDate) {
    const customDate = new Date(p.alarmCustomDate);
    if (!isNaN(customDate.getTime())) {
      const isTriggered = todayMs >= customDate.getTime();
      return {
        isAlarmed: isTriggered,
        reason: isTriggered 
          ? `Alarme agendado atingido (${new Date(p.alarmCustomDate).toLocaleDateString('pt-PT')})` 
          : `Alarme agendado para ${new Date(p.alarmCustomDate).toLocaleDateString('pt-PT')}`,
        nextAlarmDate: p.alarmCustomDate
      };
    }
  }

  // Case 2: Alarm was eliminated/dismissed
  if (p.alarmEliminatedAt) {
    const nextAlarmMs = p.alarmEliminatedAt + THIRTY_DAYS_MS;
    const isTriggered = todayMs >= nextAlarmMs;
    const nextAlarmDateStr = new Date(nextAlarmMs).toISOString().split('T')[0];
    return {
      isAlarmed: isTriggered,
      reason: isTriggered 
        ? `Prazo de 30 dias esgotado desde a eliminação do alarme` 
        : `Alarme adiado. Próximo alarme em ${new Date(nextAlarmMs).toLocaleDateString('pt-PT')}`,
      nextAlarmDate: nextAlarmDateStr
    };
  }

  // Case 3: Default stalled logic
  const lastAct = getLastActionDate(p);
  const diffMs = todayMs - lastAct.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const isTriggered = diffMs >= THIRTY_DAYS_MS;
  const nextAlarmMs = lastAct.getTime() + THIRTY_DAYS_MS;
  const nextAlarmDateStr = new Date(nextAlarmMs).toISOString().split('T')[0];

  return {
    isAlarmed: isTriggered,
    reason: isTriggered 
      ? `Processo sem novos atos registados há ${diffDays} dias (Último ato praticado em ${lastAct.toLocaleDateString('pt-PT')})` 
      : `Último ato praticado há ${diffDays} dias. Próximo alarme automático em ${new Date(nextAlarmMs).toLocaleDateString('pt-PT')}`,
    nextAlarmDate: nextAlarmDateStr
  };
}

export default function App() {
  const [entered, setEntered] = useState<boolean>(false);
  const [selectedTab, setSelectedTab] = useState<'inicial' | 'pesquisa' | 'estatistica' | 'atores' | 'lixeira'>('inicial');
  const [trashSubTab, setTrashSubTab] = useState<'processos' | 'documentos'>('processos');
  const [activeProcessId, setActiveProcessId] = useState<number | undefined>(undefined);
  const [showWizard, setShowWizard] = useState<boolean>(false);
  const [adjustingAlarmProcess, setAdjustingAlarmProcess] = useState<Processo | null>(null);
  const [newAlarmDate, setNewAlarmDate] = useState<string>('');

  // Statistics filters
  const [statsStartDate, setStatsStartDate] = useState<string>('');
  const [statsEndDate, setStatsEndDate] = useState<string>('');
  
  // Bottleneck analysis filters / states
  const [bottleneckMetric, setBottleneckMetric] = useState<'avg' | 'max'>('avg');
  const [expandedBottleneckPhase, setExpandedBottleneckPhase] = useState<string | null>(null);
  const [showMorePhases, setShowMorePhases] = useState<Record<string, boolean>>({});
  
  // Timeline view state
  const [viewingProcess, setViewingProcess] = useState<Processo | null>(null);
  const [wizardStartStep, setWizardStartStep] = useState<number | undefined>(undefined);
  const [wizardStartSubStep, setWizardStartSubStep] = useState<number | undefined>(undefined);

  // Lists and Search
  const [allProcessos, setAllProcessos] = useState<Processo[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'autuacao' | 'instrucao' | 'decisao' | 'revisao' | 'findo'>('all');
  const [cargoFilter, setCargoFilter] = useState<'all' | 'juiz' | 'oficial' | 'assistente'>('all');

  // Directory / database of instructors and judges
  const [instrutores, setInstrutores] = useState<Instrutor[]>([]);
  const [juizes, setJuizes] = useState<Juiz[]>([]);
  
  const [actorType, setActorType] = useState<'instrutor' | 'juiz' | 'oficial' | 'assistente'>('instrutor');
  const [editingActorId, setEditingActorId] = useState<number | null>(null);
  const [selectedCadastroActor, setSelectedCadastroActor] = useState<{
    nome: string;
    cargo: 'instrutor' | 'juiz' | 'oficial' | 'assistente';
    actor: any;
  } | null>(null);
  const [actorForm, setActorForm] = useState<{
    nome: string;
    nuit: string;
    emails: string[];
    telefones: string[];
    moradas: Array<{ endereco: string; isNotification: boolean }>;
  }>({
    nome: '',
    nuit: '',
    emails: [''],
    telefones: [''],
    moradas: [{ endereco: '', isNotification: true }]
  });

  // Custom UI notification to bypass window.alert constraint
  const [uiAlert, setUiAlert] = useState<{ message: string; type: 'success' | 'info' | 'error' } | null>(null);

  // Notes and Alarm State
  const [currentUserEmail, setCurrentUserEmail] = useState('amitomj@gmail.com');
  const [notesModalData, setNotesModalData] = useState<{
    processo: Processo;
    nodeKey?: string;
    nodeTitle?: string;
  } | null>(null);
  const [activeAlarmNote, setActiveAlarmNote] = useState<{ processo: Processo; nota: ProcessoNota } | null>(null);

  // Background alarm and reminder checker (runs every 10 seconds)
  useEffect(() => {
    const checkAlarms = () => {
      const now = Date.now();
      for (const p of allProcessos) {
        if (!p.notes) continue;
        for (const n of p.notes) {
          if (n.reminderAt && !n.alarmDismissed) {
            const reminderTime = new Date(n.reminderAt).getTime();
            if (reminderTime <= now) {
              // Trigger active alarm! Play synthesized bell sound.
              try {
                const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
                
                const playChime = (freq: number, delay: number, duration: number) => {
                  const osc = audioCtx.createOscillator();
                  const gain = audioCtx.createGain();
                  osc.type = 'sine';
                  osc.frequency.setValueAtTime(freq, audioCtx.currentTime + delay);
                  gain.gain.setValueAtTime(0.15, audioCtx.currentTime + delay);
                  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + delay + duration);
                  osc.connect(gain);
                  gain.connect(audioCtx.destination);
                  osc.start(audioCtx.currentTime + delay);
                  osc.stop(audioCtx.currentTime + delay + duration);
                };

                playChime(587.33, 0, 0.6); // D5
                playChime(880, 0.15, 0.75); // A5
              } catch (e) {
                console.warn('Audio contextual alarm feedback bypassed:', e);
              }
              
              setActiveAlarmNote({ processo: p, nota: n });
              return; // Show one alarm at a time to prevent overlay fatigue
            }
          }
        }
      }
    };

    checkAlarms();
    const timer = setInterval(checkAlarms, 10000);
    return () => clearInterval(timer);
  }, [allProcessos]);

  const handleDismissAlarm = async (pId: number, noteId: string) => {
    try {
      const p = allProcessos.find(item => item.id === pId);
      if (!p || !p.notes) return;
      const updatedNotes = p.notes.map(n => n.id === noteId ? { ...n, alarmDismissed: true } : n);
      const updatedProcess = { ...p, notes: updatedNotes };
      await db.processos.put(updatedProcess);
      await loadProcesses();
      setActiveAlarmNote(null);
      triggerAlert('Alarme concluído e desativado.', 'success');
    } catch (err) {
      console.error('Error dismissing alarm:', err);
      triggerAlert('Erro ao desligar o alarme.', 'error');
    }
  };

  const handleSnoozeAlarm = async (pId: number, noteId: string) => {
    try {
      const p = allProcessos.find(item => item.id === pId);
      if (!p || !p.notes) return;
      // Snooze for 5 minutes
      const newReminderAt = new Date(Date.now() + 5 * 60 * 1000).toISOString().slice(0, 16);
      const updatedNotes = p.notes.map(n => n.id === noteId ? { ...n, reminderAt: newReminderAt, alarmDismissed: false } : n);
      const updatedProcess = { ...p, notes: updatedNotes };
      await db.processos.put(updatedProcess);
      await loadProcesses();
      setActiveAlarmNote(null);
      triggerAlert('Alarme adiado por 5 minutos.', 'info');
    } catch (err) {
      console.error('Error snoozing alarm:', err);
      triggerAlert('Erro ao adiar o alarme.', 'error');
    }
  };

  // Custom Confirmation Dialog to bypass sandboxed iframe browser pop-up blocks
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
    confirmText?: string;
    cancelText?: string;
    isDestructive?: boolean;
  } | null>(null);

  const triggerAlert = (message: string, type: 'success' | 'info' | 'error' = 'info') => {
    setUiAlert({ message, type });
    setTimeout(() => setUiAlert(null), 3500);
  };

  // Load processes from database
  const loadProcesses = async () => {
    try {
      const items = await db.processos.toArray();
      // Sort newest updated first
      items.sort((a, b) => b.updatedAt - a.updatedAt);
      setAllProcessos(items);
    } catch (err) {
      console.error('Error listing processes:', err);
    }
  };

  const loadActors = async () => {
    try {
      let allInst = await db.instrutores.toArray();
      let allJuiz = await db.juizes.toArray();

      if (allInst.length === 0) {
        await db.instrutores.bulkAdd([
          { nome: 'Dra. Anabela Vaz', nuit: '100482934', email: 'anabela.vaz@csmj.org.mz', telefone: '+258 82 455 1209' },
          { nome: 'Dr. Carlos Tembe', nuit: '100829311', email: 'carlos.tembe@csmj.org.mz', telefone: '+258 84 991 3340' },
          { nome: 'Dra. Maria Helena Mondlane', nuit: '100234120', email: 'maria.helena@csmj.org.mz', telefone: '+258 87 232 5599' }
        ]);
        allInst = await db.instrutores.toArray();
      }

      if (allJuiz.length === 0) {
        await db.juizes.bulkAdd([
          { nome: 'Juiz Conselheiro Dr. Salvador Mondlane', nuit: '100112200', email: 'salvador.mondlane@csmj.org.mz', telefone: '+258 84 100 0011' },
          { nome: 'Juíza Conselheira Dra. Maria de Fátima', nuit: '100112233', email: 'maria.fatima@dj.org.mz', telefone: '+258 82 200 4455' }
        ]);
        allJuiz = await db.juizes.toArray();
      }

      setInstrutores(allInst);
      setJuizes(allJuiz);
    } catch (err) {
      console.error('Error loading actors:', err);
    }
  };

  useEffect(() => {
    if (entered) {
      loadProcesses();
      loadActors();
    }
  }, [entered, showWizard, viewingProcess]);

  const handleSaveActor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actorForm.nome.trim()) {
      triggerAlert('O nome é obrigatório.', 'error');
      return;
    }

    try {
      const record = {
        nome: actorForm.nome.trim(),
        nuit: actorForm.nuit.trim() || undefined,
        emails: actorForm.emails.map(x => x.trim()).filter(Boolean),
        telefones: actorForm.telefones.map(x => x.trim()).filter(Boolean),
        moradas: actorForm.moradas.map(m => ({ endereco: m.endereco.trim(), isNotification: m.isNotification })).filter(m => m.endereco),
        // Fallbacks for single fields compatibility
        email: actorForm.emails.find(x => x.trim()) || undefined,
        telefone: actorForm.telefones.find(x => x.trim()) || undefined,
        cargo: actorType === 'instrutor' ? 'instrutor' : actorType
      };

      if (editingActorId !== null) {
        if (actorType === 'instrutor') {
          await db.instrutores.update(editingActorId, record);
          triggerAlert('Instrutor atualizado com sucesso.', 'success');
        } else {
          await db.juizes.update(editingActorId, record);
          triggerAlert('Registo atualizado com sucesso.', 'success');
        }
      } else {
        if (actorType === 'instrutor') {
          await db.instrutores.add(record);
          triggerAlert('Instrutor registado com sucesso.', 'success');
        } else {
          await db.juizes.add(record);
          triggerAlert('Registo adicionado com sucesso.', 'success');
        }
      }

      // Reset form and reload list
      setActorForm({
        nome: '',
        nuit: '',
        emails: [''],
        telefones: [''],
        moradas: [{ endereco: '', isNotification: true }]
      });
      setEditingActorId(null);
      loadActors();
    } catch (err) {
      console.error('Error saving actor:', err);
      triggerAlert('Erro ao guardar o registo.', 'error');
    }
  };

  const handleDeleteActor = (type: 'instrutor' | 'juiz' | 'oficial' | 'assistente', id: number) => {
    setConfirmDialog({
      title: 'Remover Ator?',
      message: 'Tem a certeza que deseja remover este registo de ator?',
      confirmText: 'Confirmar Remoção',
      cancelText: 'Anular',
      isDestructive: true,
      onConfirm: async () => {
        try {
          if (type === 'instrutor') {
            await db.instrutores.delete(id);
            triggerAlert('Instrutor removido.', 'success');
          } else {
            await db.juizes.delete(id);
            triggerAlert('Registo removido.', 'success');
          }
          loadActors();
        } catch (err) {
          console.error('Error deleting actor:', err);
          triggerAlert('Erro ao remover o registo.', 'error');
        }
        setConfirmDialog(null);
      }
    });
  };

  const handleStartEditActor = (type: 'instrutor' | 'juiz' | 'oficial' | 'assistente', actor: any) => {
    setActorType(type);
    setEditingActorId(actor.id);
    setActorForm({
      nome: actor.nome,
      nuit: actor.nuit || '',
      emails: actor.emails && actor.emails.length > 0 ? actor.emails : [actor.email || ''],
      telefones: actor.telefones && actor.telefones.length > 0 ? actor.telefones : [actor.telefone || ''],
      moradas: actor.moradas && actor.moradas.length > 0 ? actor.moradas : (actor.tribunal ? [{ endereco: actor.tribunal, isNotification: true }] : [{ endereco: '', isNotification: true }])
    });
  };

  const handleCancelEditActor = () => {
    setEditingActorId(null);
    setActorForm({
      nome: '',
      nuit: '',
      emails: [''],
      telefones: [''],
      moradas: [{ endereco: '', isNotification: true }]
    });
  };

  const handleDeleteProcess = (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setConfirmDialog({
      title: 'Mover Processo para o Arquivo?',
      message: 'Deseja mover este processo para o Arquivo de Segurança / Lixeira? Poderá recuperá-lo a qualquer momento.',
      confirmText: 'Mover para Arquivo',
      cancelText: 'Anular',
      isDestructive: true,
      onConfirm: async () => {
        try {
          const process = await db.processos.get(id);
          if (process) {
            process.deleted = true;
            process.deletedAt = Date.now();
            process.updatedAt = Date.now();
            await db.processos.put(process);
            triggerAlert('Processo movido para o Arquivo de Segurança.', 'success');
            loadProcesses();
            if (viewingProcess?.id === id) {
              setViewingProcess(null);
            }
          }
        } catch (err) {
          console.error('Error soft deleting process:', err);
          triggerAlert('Erro ao mandar processo para a lixeira.', 'error');
        }
        setConfirmDialog(null);
      }
    });
  };

  const handleRestoreProcess = async (id: number) => {
    try {
      const process = await db.processos.get(id);
      if (process) {
        process.deleted = false;
        delete process.deleted;
        delete process.deletedAt;
        process.updatedAt = Date.now();
        await db.processos.put(process);
        triggerAlert('Processo restaurado com sucesso.', 'success');
        loadProcesses();
      }
    } catch (err) {
      console.error('Error restoring process:', err);
      triggerAlert('Erro ao recuperar o processo.', 'error');
    }
  };

  const handlePermanentDeleteProcess = (id: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setConfirmDialog({
      title: 'Eliminar Processo de Vez?',
      message: 'Tem a certeza absoluta de que deseja apagar permanentemente este processo? Esta ação é irreversível e eliminará de vez todos os dados e documentos do mesmo.',
      confirmText: 'Eliminar de vez',
      cancelText: 'Cancelar',
      isDestructive: true,
      onConfirm: async () => {
        try {
          await db.processos.delete(id);
          triggerAlert('Processo eliminado permanentemente.', 'success');
          loadProcesses();
          if (viewingProcess?.id === id) {
            setViewingProcess(null);
          }
        } catch (err) {
          console.error('Error permanently deleting process:', err);
          triggerAlert('Erro ao eliminar processo em definitivo.', 'error');
        }
        setConfirmDialog(null);
      }
    });
  };

  const handleRestoreDocument = async (processId: number, fileId: string) => {
    try {
      const process = await db.processos.get(processId);
      if (process) {
        const deletedAnexos = process.deletedAnexos || [];
        const foundIndex = deletedAnexos.findIndex(item => item.anexo.id === fileId);
        if (foundIndex !== -1) {
          const entry = deletedAnexos[foundIndex];
          const key = entry.key;
          
          const currentAnexos = { ...(process.anexos || {}) };
          currentAnexos[key] = [...(currentAnexos[key] || []), entry.anexo];
          
          const updatedDeleted = deletedAnexos.filter(item => item.anexo.id !== fileId);
          
          process.anexos = currentAnexos;
          process.deletedAnexos = updatedDeleted;
          process.updatedAt = Date.now();
          
          await db.processos.put(process);
          triggerAlert('Documento recuperado com sucesso.', 'success');
          loadProcesses();
          if (viewingProcess?.id === processId) {
            setViewingProcess({ ...process });
          }
        }
      }
    } catch (err) {
      console.error('Error restoring document:', err);
      triggerAlert('Erro ao recuperar o documento.', 'error');
    }
  };

  const handlePermanentDeleteDocument = (processId: number, fileId: string) => {
    setConfirmDialog({
      title: 'Apagar Documento de Vez?',
      message: 'Tem a certeza absoluta de que deseja apagar permanentemente este documento? Esta ação é irreversível.',
      confirmText: 'Eliminar de vez',
      cancelText: 'Cancelar',
      isDestructive: true,
      onConfirm: async () => {
        try {
          const process = await db.processos.get(processId);
          if (process) {
            const deletedAnexos = process.deletedAnexos || [];
            const updatedDeleted = deletedAnexos.filter(item => item.anexo.id !== fileId);
            
            process.deletedAnexos = updatedDeleted;
            process.updatedAt = Date.now();
            
            await db.processos.put(process);
            triggerAlert('Documento apagado permanentemente.', 'success');
            loadProcesses();
            if (viewingProcess?.id === processId) {
              setViewingProcess({ ...process });
            }
          }
        } catch (err) {
          console.error('Error deleting document permanently:', err);
          triggerAlert('Erro ao apagar o documento definitivamente.', 'error');
        }
        setConfirmDialog(null);
      }
    });
  };

  const handleGenerateDemoData = async () => {
    try {
      await loadActors();
      const dbInstructors = await db.instrutores.toArray();
      const instrutor1 = dbInstructors[0] || { id: 1, nome: 'Dra. Anabela Vaz' };
      const instrutor2 = dbInstructors[1] || { id: 2, nome: 'Dr. Carlos Tembe' };

      const dummyPdf = "data:application/pdf;base64,JVBERi0xLjQKJYoOKyUKMSAwIG9iagogIDw8L1R5cGUgL0NhdGFsb2cgL1BhZ2VzIDIgMCBSPj4KZW5kb2JqCjIgMCBvYmogIDw8L1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDE+PgplbmRvYmoKMyAwIG9iagogIDw8L1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCA1OTUgODQyXSAvQ29udGVudHMgNCAwIFI+PgplbmRvYmoKNCAwIG9iagogIDw8L0xlbmd0aCAzNT4+CnN0cmVhbQpCVCAvRjEgMjQgVGYgNzAgNzAwIFRkIChEb2N1bWVudG8gRmljdGljaW8gQ1NNSikgVmogRVQKZW5kc3RyZWFtCmVuZG9iagp4cmVmCjAgNQowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMTUgMDAwMDAgbiAKMDAwMDAwMDA3MCAwMDAwMCBuIAowMDAwMDAwMTI1IDAwMDAwIG4gCjAwMDAwMDAyMjIgMDAwMDAgbiAKdHJhaWxlcagogIDw8L1NpemUgNSAvUm9vdCAxIDAgUj4+CnN0YXJ0eHJlZgoyODQKJSVFT0Y=";

      const p1: Processo = {
        numeroProcesso: "P-CSMJ-2026/049",
        dataProcesso: "2026-03-15",
        nomeArguido: "Dr. Anastácio Salvador Maposse",
        nuitArguido: "100234551",
        cargoArguido: "juiz",
        tribunal: "Tribunal Judicial da Província de Maputo",
        instrutorId: instrutor1.id,
        instrutorNome: instrutor1.nome,
        step: 3,
        tipoFacto: "Participação espontânea",
        detalheFacto: "Ausência prolongada e injustificada ao serviço judicial por mais de 30 dias consecutivos sem qualquer aviso.",
        decisao: "instrucao",
        arquivado: false,
        csmjFase: true,
        iniciarInstrucao: true,
        instrucaoFases: { i1: true, i2: true, i3: true },
        inspecaoFases: { f1: true, f2: true, f2_1: true, f3: true, f4: true },
        decisaoInspecao: "sim",
        anexos: {
          'Abertura de Processo': [
            { id: 'anexo_1_1', name: '1_Auto_de_Participacao_Injustificada.pdf', size: 125000, type: 'application/pdf', dataUrl: dummyPdf, notes: 'Comunicação oficial de ausência de juiz de direito.' }
          ],
          'Instrução - Notificação de Acusações': [
            { id: 'anexo_1_2', name: '2_Notificacao_de_Nota_de_Acusacao.pdf', size: 95000, type: 'application/pdf', dataUrl: dummyPdf, notes: 'Fé de notificação entregue pessoalmente.' }
          ],
          'Acórdão da Decisão': [
            { id: 'anexo_1_3', name: '3_Acordao_CSMJ_Deliberacao_Demissao.pdf', size: 210000, type: 'application/pdf', dataUrl: dummyPdf, notes: 'Deliberação final do Plenário de sanção de demissão.' }
          ]
        },
        status: "saved",
        diligenciasInstrutor: true,
        diligenciasArguido: true,
        diligenciasAceites: true,
        diligenciasNaoAceites: false,
        recursoArguidoChoice: "nao_recorreu",
        recursoDecisaoInstrutor: false,
        decisaoRecurso: null,
        conclusaoIndicios: "existem",
        relatorioFinal: true,
        apresentacaoDL: true,
        dlInconsistencias: "nao_deteta",
        dlRemessaPlenario: true,
        dlDecideDevolucao: false,
        dlDevolucaoInstrutor: false,
        dlSanaInconsistencia: false,
        dlCycles: [],
        faseSeguinteParecer: true,
        faseSeguinteEnvioPres: true,
        faseSeguinteConvocacao: true,
        convocaoDecisao: "sancoes",
        updatedAt: Date.now() - 3600000 * 2 // 2 hours ago
      };

      const p2: Processo = {
        numeroProcesso: "P-CSMJ-2026/054",
        dataProcesso: "2026-04-01",
        nomeArguido: "Dra. Filomena Beatriz Macuácua",
        nuitArguido: "100293444",
        cargoArguido: "oficial",
        tribunal: "Tribunal Judicial da Província de Nampula",
        instrutorId: instrutor2.id,
        instrutorNome: instrutor2.nome,
        step: 3,
        tipoFacto: "Conhecimento direto do CSMJ",
        detalheFacto: "Supostas irregularidades graves na concessão de ordens de soltura de arguidos em prisão preventiva.",
        decisao: "instrucao",
        arquivado: true, // Mark archived because final decision is acquittal/archival
        csmjFase: true,
        iniciarInstrucao: true,
        instrucaoFases: { i1: true, i2: true, i3: true },
        inspecaoFases: { f1: true, f2: true, f2_1: true, f3: true, f4: true },
        decisaoInspecao: "sim",
        anexos: {
          'Abertura de Processo': [
            { id: 'anexo_2_1', name: '1_Copia_Denuncia_e_Atos_Soltura.pdf', size: 145000, type: 'application/pdf', dataUrl: dummyPdf, notes: 'Análise preliminar de legalidade.' }
          ],
          'Relatório de Instrução': [
            { id: 'anexo_2_2', name: '2_Relatorio_Instrutor_Fundamento_Inexistente.pdf', size: 102000, type: 'application/pdf', dataUrl: dummyPdf, notes: 'Relatório do instrutor propõe arquivamento imediato por falta de indícios.' }
          ],
          'Acórdão da Decisão': [
            { id: 'anexo_2_3', name: '3_Acordao_CSMJ_Arquivamento_Final.pdf', size: 185000, type: 'application/pdf', dataUrl: dummyPdf, notes: 'Certidão de arquivamento ratificada pelo Plenário.' }
          ]
        },
        status: "saved",
        diligenciasInstrutor: true,
        diligenciasArguido: true,
        diligenciasAceites: true,
        diligenciasNaoAceites: false,
        recursoArguidoChoice: "nao_recorreu",
        recursoDecisaoInstrutor: false,
        decisaoRecurso: null,
        conclusaoIndicios: "nao_existem",
        relatorioFinal: true,
        apresentacaoDL: true,
        dlInconsistencias: "nao_deteta",
        dlRemessaPlenario: true,
        dlDecideDevolucao: false,
        dlDevolucaoInstrutor: false,
        dlSanaInconsistencia: false,
        dlCycles: [],
        faseSeguinteParecer: true,
        faseSeguinteEnvioPres: true,
        faseSeguinteConvocacao: true,
        convocaoDecisao: "arquivamento",
        updatedAt: Date.now()
      };

      await db.processos.add(p1);
      await db.processos.add(p2);
      await loadProcesses();
      triggerAlert('Dois processos de teste completos gerados com sucesso!', 'success');
    } catch (err) {
      console.error('Error generating demo data:', err);
      triggerAlert('Erro ao gerar processos de teste.', 'error');
    }
  };

  // Active vs Soft deleted processes
  const activeProcessos = allProcessos.filter((p) => p.deleted !== true);
  const deletedProcessos = allProcessos.filter((p) => p.deleted === true);

  // Alarmed processes
  const alarmedProcessos = activeProcessos.filter((p) => getProcessAlarmState(p).isAlarmed);
  const alarmedProcessosCount = alarmedProcessos.length;

  // Stats calculation
  const totalCount = activeProcessos.length;
  const draftCount = activeProcessos.filter((p) => p.status === 'draft').length;
  const activeInstructionCount = activeProcessos.filter((p) => p.iniciarInstrucao && !p.arquivado).length;
  const archivedCount = activeProcessos.filter((p) => p.arquivado).length;

  // Get filtered processes for statistics based on date range
  const getFilteredStatsProcessos = () => {
    return activeProcessos.filter(p => {
      if (statsStartDate) {
        const startMs = new Date(statsStartDate).getTime();
        if (p.updatedAt < startMs) return false;
      }
      if (statsEndDate) {
        const endMs = new Date(statsEndDate).setHours(23, 59, 59, 999);
        if (p.updatedAt > endMs) return false;
      }
      return true;
    });
  };

  // Get duration in days for a process
  const getProcessDurationDays = (p: Processo) => {
    let startMs = p.updatedAt - (15 * 24 * 3600 * 1000); // default fallback
    if (p.datasAtos) {
      const dates = Object.values(p.datasAtos).map(d => new Date(d).getTime()).filter(t => !isNaN(t));
      if (dates.length > 0) {
        startMs = Math.min(...dates);
      }
    }
    
    let endMs = p.updatedAt;
    if (p.datasAtos) {
      const dates = Object.values(p.datasAtos).map(d => new Date(d).getTime()).filter(t => !isNaN(t));
      if (dates.length > 0) {
        endMs = Math.max(...dates);
      }
    }
    
    const diffMs = endMs - startMs;
    const days = Math.max(1, Math.round(diffMs / (24 * 3600 * 1000)));
    return days;
  };

  // Export statistics report to PDF
  const exportStatsToPdf = () => {
    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      const filteredProcs = getFilteredStatsProcessos();

      // Theme Colors
      const primaryColor = [79, 70, 229]; // Indigo
      const darkColor = [30, 41, 59]; // Slate 800
      const lightGray = [241, 245, 249]; // Slate 100

      // Helper to add header on pages
      const addHeader = (pageNum: number) => {
        doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
        doc.rect(0, 0, 210, 8, 'F'); // Top colored band
        
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(10);
        doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
        doc.text("CONSELHO SUPERIOR DA MAGISTRATURA JUDICIAL", 15, 18);
        
        doc.setFont("Helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text("Moçambique - Plataforma Oficial de Gestão Disciplinar", 15, 22);
        
        doc.setDrawColor(226, 232, 240);
        doc.line(15, 24, 195, 24);
      };

      // Helper to add footer
      const addFooter = (pageNum: number, totalPages: number) => {
        doc.setDrawColor(226, 232, 240);
        doc.line(15, 280, 195, 280);
        
        doc.setFont("Helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text("Relatório gerado automaticamente pelo Gestor Disciplinar CSMJ", 15, 285);
        doc.text(`Página ${pageNum} de ${totalPages}`, 180, 285);
      };

      addHeader(1);

      // Title Section
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(16);
      doc.setTextColor(darkColor[0], darkColor[1], darkColor[2]);
      doc.text("RELATÓRIO ESTATÍSTICO DE PROCESSOS DISCIPLINARES", 15, 36);

      // Subtitle with date filter info
      doc.setFont("Helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      const rangeText = (statsStartDate || statsEndDate) 
        ? `Intervalo de datas selecionado: ${statsStartDate || 'Início'} até ${statsEndDate || 'Atual'}`
        : "Intervalo de datas selecionado: Todo o histórico registado";
      doc.text(rangeText, 15, 42);
      doc.text(`Data de Emissão: ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}`, 15, 46);

      // Summary Metrics (Grid cards drawn as table)
      doc.setFillColor(lightGray[0], lightGray[1], lightGray[2]);
      doc.rect(15, 52, 180, 22, 'F');
      
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text("TOTAL PROCESSOS", 18, 58);
      doc.text("PENDENTES", 55, 58);
      doc.text("INSTRUÇÃO ATIVA", 90, 58);
      doc.text("ARQUIVADOS", 130, 58);
      doc.text("SANÇÕES APLICADAS", 162, 58);

      const tot = filteredProcs.length;
      const pend = filteredProcs.filter(p => p.status === 'draft').length;
      const inst = filteredProcs.filter(p => p.iniciarInstrucao && !p.arquivado).length;
      const arq = filteredProcs.filter(p => p.arquivado).length;
      const sanc = filteredProcs.filter(p => p.convocaoDecisao === 'sancoes').length;

      doc.setFontSize(14);
      doc.setTextColor(darkColor[0], darkColor[1], darkColor[2]);
      doc.text(tot.toString(), 18, 67);
      doc.text(pend.toString(), 55, 67);
      doc.text(inst.toString(), 90, 67);
      doc.text(arq.toString(), 130, 67);
      doc.text(sanc.toString(), 162, 67);

      // Section 1: Distribuição por Tipo de Arguido
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(darkColor[0], darkColor[1], darkColor[2]);
      doc.text("1. Distribuição por Tipo de Arguido", 15, 84);

      const juizesCount = filteredProcs.filter(p => p.cargoArguido === 'juiz').length;
      const oficiaisCount = filteredProcs.filter(p => p.cargoArguido === 'oficial').length;
      const assistentesCount = filteredProcs.filter(p => p.cargoArguido === 'assistente').length;
      const outrosCargoCount = filteredProcs.length - (juizesCount + oficiaisCount + assistentesCount);

      doc.setFont("Helvetica", "normal");
      doc.setFontSize(9);
      doc.text(`- Juízes: ${juizesCount} processos (${tot > 0 ? Math.round((juizesCount/tot)*100) : 0}%)`, 20, 91);
      doc.text(`- Oficiais de Justiça: ${oficiaisCount} processos (${tot > 0 ? Math.round((oficiaisCount/tot)*100) : 0}%)`, 20, 96);
      doc.text(`- Assistentes de Oficial de Justiça: ${assistentesCount} processos (${tot > 0 ? Math.round((assistentesCount/tot)*100) : 0}%)`, 20, 101);
      if (outrosCargoCount > 0) {
        doc.text(`- Outros / Não declarados: ${outrosCargoCount} processos (${tot > 0 ? Math.round((outrosCargoCount/tot)*100) : 0}%)`, 20, 106);
      }

      // Section 2: Conhecimento de Factos
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(12);
      doc.text("2. Meios de Conhecimento dos Factos", 15, 116);

      const fatosMap: Record<string, number> = {};
      filteredProcs.forEach(p => {
        const k = p.tipoFacto || 'Não especificado';
        fatosMap[k] = (fatosMap[k] || 0) + 1;
      });

      let yPos = 123;
      doc.setFont("Helvetica", "normal");
      doc.setFontSize(9);
      Object.entries(fatosMap).forEach(([tipo, count]) => {
        doc.text(`- ${tipo}: ${count} processos (${tot > 0 ? Math.round((count/tot)*100) : 0}%)`, 20, yPos);
        yPos += 5;
      });

      // Section 3: Distribuição por Instrutor do Processo
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(12);
      doc.text("3. Distribuição por Instrutor de Processo", 15, yPos + 4);

      const instMap: Record<string, number> = {};
      filteredProcs.forEach(p => {
        const name = p.instrutorNome || 'Sem instrutor atribuído';
        instMap[name] = (instMap[name] || 0) + 1;
      });

      yPos += 11;
      doc.setFont("Helvetica", "normal");
      doc.setFontSize(9);
      Object.entries(instMap).forEach(([name, count]) => {
        doc.text(`- ${name}: ${count} processos (${tot > 0 ? Math.round((count/tot)*100) : 0}%)`, 20, yPos);
        yPos += 5;
      });

      // Page 2
      doc.addPage();
      addHeader(2);

      // Section 4: Duração dos Processos
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(12);
      doc.text("4. Duração Média dos Processos", 15, 36);

      const durations = filteredProcs.map(p => ({
        proc: p,
        days: getProcessDurationDays(p)
      }));

      const avgDuration = durations.length > 0 
        ? Math.round(durations.reduce((acc, d) => acc + d.days, 0) / durations.length) 
        : 0;

      doc.setFont("Helvetica", "normal");
      doc.setFontSize(10);
      doc.text(`A duração média dos processos filtrados é de ${avgDuration} dias.`, 15, 43);

      // Longest duration (Top 15)
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(11);
      doc.text("15 Processos de Maior Duração (Dias):", 15, 54);

      const longest = [...durations].sort((a, b) => b.days - a.days).slice(0, 15);
      
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text("N.º PROCESSO", 20, 61);
      doc.text("ARGUIDO", 65, 61);
      doc.text("TRIBUNAL", 125, 61);
      doc.text("DURAÇÃO (DIAS)", 175, 61);

      doc.setDrawColor(226, 232, 240);
      doc.line(15, 63, 195, 63);

      let dY = 68;
      doc.setFont("Helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(darkColor[0], darkColor[1], darkColor[2]);
      longest.forEach((item) => {
        doc.text(item.proc.numeroProcesso || `ID #${item.proc.id}`, 20, dY);
        doc.text(item.proc.nomeArguido.substring(0, 32), 65, dY);
        doc.text((item.proc.tribunal || '-').substring(0, 26), 125, dY);
        doc.text(`${item.days} dias`, 175, dY);
        dY += 5;
      });

      // Shortest duration (Top 15)
      dY += 5;
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(11);
      doc.text("15 Processos de Menor Duração (Dias):", 15, dY);

      const shortest = [...durations].sort((a, b) => a.days - b.days).slice(0, 15);

      dY += 7;
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text("N.º PROCESSO", 20, dY);
      doc.text("ARGUIDO", 65, dY);
      doc.text("TRIBUNAL", 125, dY);
      doc.text("DURAÇÃO (DIAS)", 175, dY);

      doc.setDrawColor(226, 232, 240);
      doc.line(15, dY + 2, 195, dY + 2);

      dY += 7;
      doc.setFont("Helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(darkColor[0], darkColor[1], darkColor[2]);
      shortest.forEach((item) => {
        doc.text(item.proc.numeroProcesso || `ID #${item.proc.id}`, 20, dY);
        doc.text(item.proc.nomeArguido.substring(0, 32), 65, dY);
        doc.text((item.proc.tribunal || '-').substring(0, 26), 125, dY);
        doc.text(`${item.days} dias`, 175, dY);
        dY += 5;
      });

      // Page 3: Análise de Entraves e Gargalos (Gargalos)
      doc.addPage();
      addHeader(3);

      doc.setFont("Helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(darkColor[0], darkColor[1], darkColor[2]);
      doc.text("5. Análise de Entraves e Gargalos (Tempo por Fase)", 15, 36);

      doc.setFont("Helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text("Esta secção identifica as fases onde os processos disciplinares permanecem retidos por mais tempo,", 15, 43);
      doc.text("calculando a média de dias que decorre entre o registo de atos sucessivos no sistema.", 15, 48);

      // We compute bottleneckStats inside the PDF too!
      const pdfPhaseMap: Record<string, {
        totalDays: number;
        maxDays: number;
        durations: number[];
      }> = {};

      const todayMs = Date.now();

      filteredProcs.forEach(p => {
        if (!p.datasAtos) return;

        const acts = Object.entries(p.datasAtos)
          .map(([key, dateStr]) => {
            const time = new Date(dateStr as string).getTime();
            return { key, time };
          })
          .filter(act => !isNaN(act.time))
          .sort((a, b) => a.time - b.time);

        if (acts.length === 0) return;

        const isCompleted = p.arquivado || p.comunicacaoArguido || !!p.datasAtos['fase_comunicacao_arguido_doc'] || (p.status === 'saved' && p.step === 8);

        for (let i = 0; i < acts.length; i++) {
          const currentAct = acts[i];
          let durationMs = 0;

          if (i < acts.length - 1) {
            const nextAct = acts[i + 1];
            durationMs = nextAct.time - currentAct.time;
          } else {
            if (!isCompleted) {
              durationMs = todayMs - currentAct.time;
            } else {
              durationMs = 0;
            }
          }

          const days = Math.max(0, Math.round(durationMs / (24 * 3600 * 1000)));

          const key = currentAct.key;
          if (!pdfPhaseMap[key]) {
            pdfPhaseMap[key] = { totalDays: 0, maxDays: 0, durations: [] };
          }

          pdfPhaseMap[key].totalDays += days;
          pdfPhaseMap[key].durations.push(days);
          if (days > pdfPhaseMap[key].maxDays) {
            pdfPhaseMap[key].maxDays = days;
          }
        }
      });

      const pdfStatsList = Object.entries(pdfPhaseMap).map(([key, data]) => {
        const label = actNames[key] || `Fase: ${key}`;
        const processCount = data.durations.length;
        const avgDays = processCount > 0 ? Math.round(data.totalDays / processCount) : 0;
        return {
          key,
          label,
          totalDays: data.totalDays,
          avgDays,
          maxDays: data.maxDays,
          processCount
        };
      }).sort((a, b) => b.avgDays - a.avgDays);

      if (pdfStatsList.length === 0) {
        doc.setFont("Helvetica", "italic");
        doc.setFontSize(9);
        doc.text("Sem dados suficientes para mapear entraves. Registe datas nos processos.", 15, 58);
      } else {
        // Table of bottlenecks
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text("FASE / ATO DO PROCESSO", 20, 58);
        doc.text("PROCESSOS", 115, 58);
        doc.text("TEMPO MÉDIO", 140, 58);
        doc.text("TEMPO MÁXIMO", 170, 58);

        doc.setDrawColor(226, 232, 240);
        doc.line(15, 60, 195, 60);

        let pY = 66;
        doc.setFont("Helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(darkColor[0], darkColor[1], darkColor[2]);

        pdfStatsList.forEach((item) => {
          // Wrap text if too long
          const splitLabel = doc.splitTextToSize(item.label, 90);
          doc.text(splitLabel, 20, pY);
          doc.text(item.processCount.toString(), 115, pY);
          
          // Color text red if delay is long
          if (item.avgDays > 90) {
            doc.setTextColor(220, 38, 38); // Red
          } else if (item.avgDays > 30) {
            doc.setTextColor(217, 119, 6); // Amber
          } else {
            doc.setTextColor(5, 150, 105); // Green
          }
          doc.text(`${item.avgDays} dias`, 140, pY);
          
          // Reset to darkColor
          doc.setTextColor(darkColor[0], darkColor[1], darkColor[2]);
          doc.text(`${item.maxDays} dias`, 170, pY);
          
          // Move cursor based on text wrapping
          pY += (splitLabel.length * 4.5) + 2.5;
        });
      }

      // Add footers with page count 3
      doc.setPage(1);
      addFooter(1, 3);
      doc.setPage(2);
      addFooter(2, 3);
      doc.setPage(3);
      addFooter(3, 3);

      doc.save(`CSMJ_Relatorio_Estatistico_${new Date().toISOString().substring(0,10)}.pdf`);
      triggerAlert('Relatório PDF exportado com sucesso!', 'success');
    } catch (e) {
      console.error('Error generating statistics PDF:', e);
      triggerAlert('Erro ao gerar relatório em PDF.', 'error');
    }
  };

  // Real-time deleted items counters (processes + documents)
  const deletedProcessesCount = deletedProcessos.length;
  const deletedFilesCount = allProcessos.reduce((acc, p) => acc + (p.deletedAnexos?.length || 0), 0);
  const allDeletedCount = deletedProcessesCount + deletedFilesCount;

  // Flattened soft-deleted files across all processes
  const allDeletedFiles: Array<{
    processId: number;
    processNomeArguido: string;
    processNumero: string;
    key: string;
    anexoId: string;
    name: string;
    size: number;
    type: string;
    dataUrl?: string;
    notes?: string;
    deletedAt?: number;
  }> = [];

  allProcessos.forEach((p) => {
    if (p.deletedAnexos && p.deletedAnexos.length > 0) {
      p.deletedAnexos.forEach((entry) => {
        allDeletedFiles.push({
          processId: p.id!,
          processNomeArguido: p.nomeArguido,
          processNumero: p.numeroProcesso || `PROCESSO ID: ${p.id}`,
          key: entry.key,
          anexoId: entry.anexo.id,
          name: entry.anexo.name,
          size: entry.anexo.size,
          type: entry.anexo.type,
          dataUrl: entry.anexo.dataUrl,
          notes: entry.anexo.notes,
          deletedAt: entry.deletedAt,
        });
      });
    }
  });

  const handleResume = (id: number, targetStep?: number, targetSubStep?: number) => {
    setActiveProcessId(id);
    setWizardStartStep(targetStep);
    setWizardStartSubStep(targetSubStep);
    setViewingProcess(null);
    setShowWizard(true);
  };

  const handleEliminateAlarm = async (p: Processo) => {
    try {
      const updated = {
        ...p,
        alarmEliminatedAt: Date.now(),
        alarmCustomDate: undefined,
        updatedAt: Date.now()
      };
      await db.processos.put(updated);
      await loadProcesses();
      triggerAlert('Alarme eliminado com sucesso. Novo agendamento criado para daqui a 30 dias.', 'success');
    } catch (err) {
      console.error('Error eliminating alarm:', err);
      triggerAlert('Erro ao eliminar alarme.', 'error');
    }
  };

  const handleSetCustomAlarm = async (p: Processo, dateStr: string) => {
    if (!dateStr) {
      triggerAlert('Por favor, indique uma data válida.', 'error');
      return;
    }
    try {
      const updated = {
        ...p,
        alarmCustomDate: dateStr,
        alarmEliminatedAt: undefined,
        updatedAt: Date.now()
      };
      await db.processos.put(updated);
      await loadProcesses();
      triggerAlert(`Alarme reagendado para ${new Date(dateStr).toLocaleDateString('pt-PT')}.`, 'success');
      setAdjustingAlarmProcess(null);
      setNewAlarmDate('');
    } catch (err) {
      console.error('Error setting custom alarm:', err);
      triggerAlert('Erro ao definir data do alarme.', 'error');
    }
  };

  // Filter processes for Search tab (using activeProcessos only)
  const filteredProcessos = activeProcessos.filter((p) => {
    const term = searchQuery.toLowerCase().trim();
    const matchesSearch = 
      p.nomeArguido.toLowerCase().includes(term) ||
      p.nuitArguido.toLowerCase().includes(term) ||
      (p.numeroProcesso || '').toLowerCase().includes(term) ||
      (p.tribunal || '').toLowerCase().includes(term) ||
      p.tipoFacto.toLowerCase().includes(term) ||
      (p.detalheFacto || '').toLowerCase().includes(term);

    if (!matchesSearch) return false;

    // Filter by Cargo/Tipo de arguido
    if (cargoFilter !== 'all') {
      if (p.cargoArguido !== cargoFilter) return false;
    }

    // Filter by Status/Fase
    if (statusFilter !== 'all') {
      const statusObj = getProcessStatus(p);
      if (statusObj.value !== statusFilter) return false;
    }

    return true;
  });

  if (!entered) {
    // 1. Landing Page
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-between p-6 sm:p-12 text-slate-900 font-sans leading-normal selection:bg-indigo-150 selection:text-indigo-905">
        <div className="max-w-[90%] mx-auto w-full flex items-center justify-between pb-6 border-b border-slate-150">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 bg-indigo-700 text-white rounded-xl flex items-center justify-center font-black shadow-md shadow-indigo-100">
              <Scale size={20} />
            </div>
            <span className="font-black text-lg text-slate-800 tracking-tight">CSMJ Moçambique</span>
          </div>
          <span className="text-xs font-bold text-slate-400 uppercase tracking-widest font-mono">Plataforma Oficial</span>
        </div>

        <main className="max-w-4xl mx-auto w-full my-auto py-12 flex flex-col items-center text-center">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
            className="space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-indigo-50/70 border border-indigo-150 rounded-full text-xs font-extrabold text-indigo-700 uppercase tracking-wider mb-2">
              <ShieldCheck size={14} />
              Conselho Superior da Magistratura Judicial
            </div>
            
            <h1 className="text-4xl sm:text-6xl font-black text-slate-800 tracking-tight leading-none">
              Gestor de Processos Disciplinares
            </h1>
            
            <p className="text-slate-500 font-medium text-base sm:text-xl max-w-2xl mx-auto leading-relaxed">
              Sistema unificado de autuação, instrução e conformidade processual disciplinar. Registe vias de conhecimento de factos, anexe pareceres probatórios e organize deliberações oficiais.
            </p>

            <div className="pt-6">
              <button
                id="entrar-btn"
                onClick={() => setEntered(true)}
                className="px-10 py-5 bg-indigo-700 hover:bg-indigo-800 text-white font-extrabold text-base rounded-2xl shadow-xl shadow-indigo-100 cursor-pointer transform hover:-translate-y-0.5 active:translate-y-0 transition flex items-center gap-3.5 mx-auto"
              >
                <span>Entrar no Gestor</span>
                <ArrowRight size={18} />
              </button>
            </div>
          </motion.div>
        </main>

        <footer className="max-w-[90%] mx-auto w-full pt-6 border-t border-slate-150/60 text-center sm:text-left flex flex-col sm:flex-row justify-between items-center gap-4 text-xs font-bold text-slate-400">
          <p>© 2026 CSMJ. Todos os direitos reservados.</p>
          <div className="flex gap-6">
            <a href="#" className="hover:text-slate-600 transition">Regulamentos</a>
            <a href="#" className="hover:text-slate-600 transition">Termos de Uso</a>
          </div>
        </footer>
      </div>
    );
  }

  // 2. Active Wizard Screen
  if (showWizard) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-10">
        <Wizard 
          onCancel={() => {
            setShowWizard(false);
            setActiveProcessId(undefined);
            setWizardStartStep(undefined);
            setWizardStartSubStep(undefined);
            loadProcesses();
          }} 
          resumeProcessId={activeProcessId}
          initialStep={wizardStartStep}
          initialSubStep={wizardStartSubStep}
        />
      </div>
    );
  }

  // 3. Active Timeline Viewer Screen
  if (viewingProcess) {
    return (
      <div className="min-h-screen bg-slate-50 py-10 px-4 sm:px-8">
        <ProcessTimeline 
          processo={viewingProcess} 
          onBack={() => {
            setViewingProcess(null);
            loadProcesses();
          }}
          onResume={(id, step, sub) => handleResume(id, step, sub)}
          onUpdateProcess={async (updated) => {
            try {
              const processed = recalculateProcessProgress(updated);
              await db.processos.put(processed);
              setViewingProcess(processed);
              triggerAlert('Documentos atualizados com sucesso.', 'success');
            } catch (err) {
              console.error('Error updating process attachments:', err);
              triggerAlert('Erro ao atualizar documentos do processo.', 'error');
            }
          }}
        />
      </div>
    );
  }

  // 4. Main Dashboard Screen after Enter
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans selection:bg-indigo-150 selection:text-indigo-905">
      {/* Toast Alert */}
      <AnimatePresence>
        {uiAlert && (
          <motion.div 
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className={`fixed top-6 right-6 z-50 p-4 rounded-xl shadow-lg border text-sm font-bold flex items-center gap-3 ${
              uiAlert.type === 'success' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' :
              uiAlert.type === 'error' ? 'bg-red-50 text-red-800 border-red-200' :
              'bg-indigo-50 text-indigo-800 border-indigo-200'
            }`}
          >
            {uiAlert.type === 'success' && <CheckCircle size={18} className="text-emerald-600" />}
            {uiAlert.type === 'error' && <AlertCircle size={18} className="text-red-600" />}
            <span>{uiAlert.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Custom Confirmation Dialog */}
      <AnimatePresence>
        {confirmDialog && (
          <div 
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
            onClick={(e) => {
              e.stopPropagation();
              setConfirmDialog(null);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white rounded-2xl p-6 shadow-xl max-w-md w-full border border-slate-100 space-y-4 text-left"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start gap-3">
                <div className={`p-3 rounded-xl shrink-0 ${confirmDialog.isDestructive ? 'bg-red-50 text-red-600' : 'bg-indigo-50 text-indigo-600'}`}>
                  {confirmDialog.isDestructive ? <Trash2 size={22} /> : <AlertCircle size={22} />}
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 tracking-tight">
                    {confirmDialog.title}
                  </h3>
                  <p className="text-xs text-slate-500 font-bold mt-1 leading-relaxed">
                    {confirmDialog.message}
                  </p>
                </div>
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  onClick={() => setConfirmDialog(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black rounded-xl transition cursor-pointer"
                >
                  {confirmDialog.cancelText || 'Anular'}
                </button>
                <button
                  onClick={() => {
                    confirmDialog.onConfirm();
                  }}
                  style={{ backgroundColor: confirmDialog.isDestructive ? '#dc2626' : '#4f46e5' }}
                  className={`px-4 py-2 text-white text-xs font-black rounded-xl transition cursor-pointer shadow-sm hover:opacity-90 active:scale-95`}
                >
                  {confirmDialog.confirmText || 'Confirmar'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Visual Active Alarm Dialog Overlay */}
      <AnimatePresence>
        {activeAlarmNote && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-fade-in">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white rounded-2xl p-6 shadow-2xl max-w-lg w-full border-2 border-amber-500 space-y-5 text-left relative overflow-hidden"
            >
              {/* Decorative top alert border */}
              <div className="absolute top-0 left-0 right-0 h-1.5 bg-amber-500" />

              <div className="flex items-start gap-4">
                <div className="p-3 bg-amber-50 text-amber-600 rounded-2xl shrink-0 animate-bounce">
                  <Bell size={28} />
                </div>
                <div className="space-y-1">
                  <span className="bg-amber-500 text-white text-[9px] font-black uppercase px-2 py-0.5 rounded-full tracking-wider animate-pulse">
                    ⚠️ Alarme Ativo / Lembrete Urgente
                  </span>
                  <h3 className="text-lg font-black text-slate-900 tracking-tight mt-1.5">
                    Lembrete: {activeAlarmNote.nota.nodeKey ? 'Trâmite do Processo' : 'Informação Geral'}
                  </h3>
                  <p className="text-[11px] text-indigo-700 font-extrabold font-mono uppercase tracking-wide">
                    Processo: {activeAlarmNote.processo.numeroProcesso || `ID #${activeAlarmNote.processo.id}`}
                  </p>
                  <p className="text-[11px] text-slate-500 font-bold">
                    Arguido: <span className="text-slate-700 font-black">{activeAlarmNote.processo.nomeArguido}</span>
                  </p>
                </div>
              </div>

              {/* Note body */}
              <div className="p-4 bg-amber-50/45 rounded-xl border border-amber-100 max-h-36 overflow-y-auto">
                <p className="text-xs text-slate-800 font-bold whitespace-pre-wrap leading-relaxed">
                  {activeAlarmNote.nota.text}
                </p>
              </div>

              <div className="text-[10px] text-slate-400 font-bold flex items-center gap-1">
                <span>Criado por: {activeAlarmNote.nota.author}</span>
                <span>•</span>
                <span>{new Date(activeAlarmNote.nota.createdAt).toLocaleString('pt-PT')}</span>
              </div>

              {/* Action buttons */}
              <div className="flex justify-end gap-2.5 pt-1">
                <button
                  onClick={() => handleSnoozeAlarm(activeAlarmNote.processo.id!, activeAlarmNote.nota.id)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-black rounded-xl transition cursor-pointer flex items-center gap-1.5"
                >
                  <Clock size={13} className="text-slate-500" />
                  <span>Adiar (5 min)</span>
                </button>
                <button
                  onClick={() => handleDismissAlarm(activeAlarmNote.processo.id!, activeAlarmNote.nota.id)}
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-600 text-white text-xs font-black rounded-xl transition cursor-pointer shadow-sm flex items-center gap-1.5"
                >
                  <CheckCircle size={13} />
                  <span>Concluído / Ignorar</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Shared Notes Management Modal */}
      {notesModalData && (
        <NotesModal
          isOpen={!!notesModalData}
          onClose={() => {
            setNotesModalData(null);
            loadProcesses();
          }}
          processo={notesModalData.processo}
          defaultNodeKey={notesModalData.nodeKey}
          defaultNodeTitle={notesModalData.nodeTitle}
          onSaveProcess={async (updated) => {
            try {
              await db.processos.put(updated);
              setNotesModalData({ ...notesModalData, processo: updated });
              await loadProcesses();
              triggerAlert('Notas do processo atualizadas com sucesso.', 'success');
            } catch (err) {
              console.error('Error saving process notes:', err);
              triggerAlert('Erro ao guardar notas.', 'error');
            }
          }}
          allActors={[
            ...instrutores.map(i => ({ ...i, type: 'instrutor' as const })),
            ...juizes.map(j => ({ ...j, type: 'juiz' as const }))
          ]}
          currentUserEmail={currentUserEmail}
        />
      )}

      {/* Custom Reschedule Alarm Date Modal */}
      <AnimatePresence>
        {adjustingAlarmProcess && (
          <div 
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => {
              setAdjustingAlarmProcess(null);
              setNewAlarmDate('');
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white rounded-2xl p-6 shadow-xl max-w-md w-full border border-slate-100 space-y-4 text-left"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start gap-3">
                <div className="p-3 rounded-xl shrink-0 bg-amber-50 text-amber-600">
                  <Calendar size={22} />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 tracking-tight">
                    Reagendar Alarme do Processo
                  </h3>
                  <p className="text-xs text-slate-500 font-bold mt-1 leading-relaxed">
                    Escolha uma data específica para reativar o alarme deste processo. O processo é o <span className="font-mono text-indigo-700 font-extrabold">{adjustingAlarmProcess.numeroProcesso || `ID #${adjustingAlarmProcess.id}`}</span> (Arguido: {adjustingAlarmProcess.nomeArguido}).
                  </p>
                </div>
              </div>

              <div className="space-y-1.5 pt-2">
                <label className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Nova data do Alarme</label>
                <input 
                  type="date"
                  value={newAlarmDate}
                  onChange={(e) => setNewAlarmDate(e.target.value)}
                  className="w-full p-3 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-none font-semibold text-sm bg-slate-50 text-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  onClick={() => {
                    setAdjustingAlarmProcess(null);
                    setNewAlarmDate('');
                  }}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black rounded-xl transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => {
                    handleSetCustomAlarm(adjustingAlarmProcess, newAlarmDate);
                  }}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-black rounded-xl transition cursor-pointer shadow-sm active:scale-95"
                >
                  Reagendar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Top Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40 shadow-xs">
        <div className="max-w-[90%] mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => setEntered(false)}>
            <div className="w-10 h-10 bg-indigo-700 text-white rounded-xl flex items-center justify-center font-black">
              <Scale size={20} />
            </div>
            <div>
              <span className="font-black text-base text-slate-800 tracking-tight block leading-none">Gestor Disciplinar</span>
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest block mt-1">CSMJ Moçambique</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                const shareUrl = window.location.origin;
                navigator.clipboard.writeText(shareUrl);
                triggerAlert('Link de partilha copiado com sucesso para a área de transferência!', 'success');
              }}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-sm rounded-xl cursor-pointer flex items-center gap-2 border border-slate-200 transition active:scale-95"
              title="Copiar URL de partilha desta aplicação"
            >
              <Share2 size={15} className="text-slate-500" />
              <span>Partilhar App</span>
            </button>

            <button
              onClick={() => {
                setActiveProcessId(undefined);
                setShowWizard(true);
              }}
              className="px-5 py-2.5 bg-indigo-700 hover:bg-indigo-800 text-white font-extrabold text-sm rounded-xl cursor-pointer flex items-center gap-2 shadow-sm transition active:scale-95"
            >
              <Plus size={16} />
              <span>Iniciar Novo Processo</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[90%] mx-auto p-6 sm:p-8 space-y-8">
        
        {/* Dashboard Tabs & Search */}
        <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs">
          
          {/* Inner headers menu */}
          <div className="px-6 py-4 bg-slate-50/80 border-b border-slate-150 flex flex-wrap items-center justify-between gap-4">
            <div className="flex gap-2.5">
              <button
                onClick={() => setSelectedTab('inicial')}
                className={`px-4 py-2 text-xs sm:text-sm font-black rounded-lg transition duration-150 cursor-pointer flex items-center gap-1.5 border ${
                  selectedTab === 'inicial'
                    ? 'bg-amber-600 text-white border-amber-600 shadow-xs shadow-amber-100'
                    : 'bg-white text-amber-700 border-amber-200 hover:text-amber-900 hover:bg-amber-50'
                }`}
              >
                <Bell size={16} />
                <span>Página Inicial (Alarmes)</span>
                {alarmedProcessosCount > 0 && (
                  <span className="bg-amber-250 text-amber-950 select-none text-[10px] sm:text-[11px] px-2 py-0.5 rounded-full font-black ml-1 animate-pulse">
                    {alarmedProcessosCount}
                  </span>
                )}
              </button>

              <button
                onClick={() => setSelectedTab('pesquisa')}
                className={`px-4 py-2 text-xs sm:text-sm font-black rounded-lg transition duration-150 cursor-pointer flex items-center gap-1.5 border ${
                  selectedTab === 'pesquisa'
                    ? 'bg-slate-800 text-white border-slate-800'
                    : 'bg-white text-slate-600 border-slate-200 hover:text-slate-800 hover:bg-slate-100'
                }`}
              >
                <Search size={16} />
                <span>Pesquisar processos</span>
              </button>

              <button
                onClick={() => setSelectedTab('estatistica')}
                className={`px-4 py-2 text-xs sm:text-sm font-black rounded-lg transition duration-150 cursor-pointer flex items-center gap-1.5 border ${
                  selectedTab === 'estatistica'
                    ? 'bg-slate-800 text-white border-slate-800'
                    : 'bg-white text-slate-600 border-slate-200 hover:text-slate-800 hover:bg-slate-100'
                }`}
              >
                <BarChart3 size={16} />
                <span>Estatísticas</span>
              </button>

              <button
                onClick={() => setSelectedTab('atores')}
                className={`px-4 py-2 text-xs sm:text-sm font-black rounded-lg transition duration-150 cursor-pointer flex items-center gap-1.5 border ${
                  selectedTab === 'atores'
                    ? 'bg-slate-800 text-white border-slate-800'
                    : 'bg-white text-slate-600 border-slate-200 hover:text-slate-800 hover:bg-slate-100'
                }`}
              >
                <Users size={16} />
                <span>Administração</span>
              </button>

              <button
                onClick={() => setSelectedTab('lixeira')}
                className={`px-4 py-2 text-xs sm:text-sm font-black rounded-lg transition duration-150 cursor-pointer flex items-center gap-1.5 border ${
                  selectedTab === 'lixeira'
                    ? 'bg-rose-800 text-white border-rose-850 shadow-xs shadow-rose-100'
                    : 'bg-rose-50/50 text-rose-700 border-rose-100 hover:text-rose-900 hover:bg-rose-100'
                }`}
              >
                <Trash2 size={16} />
                <span>Arquivo e segurança</span>
                {allDeletedCount > 0 && (
                  <span className="bg-rose-200 text-rose-900 select-none text-[10px] sm:text-[11px] px-2 py-0.5 rounded-full font-black ml-1 scale-90">
                    {allDeletedCount}
                  </span>
                )}
              </button>
            </div>

            {selectedTab === 'pesquisa' && (
              <span className="text-xs font-bold text-slate-400 hidden sm:inline">
                Filtragem dinâmica em tempo real
              </span>
            )}
          </div>

          {/* Tab 0: Página Inicial (Alarmes e Controlo de Alertas) */}
          {selectedTab === 'inicial' && (
            <div className="p-6 space-y-6">
              <div className="bg-amber-50 border border-amber-100 rounded-2xl p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div className="space-y-1">
                  <h3 className="text-lg font-black text-amber-900 tracking-tight flex items-center gap-2">
                    <Bell className="text-amber-600 animate-pulse" size={20} />
                    <span>Controlo de Alertas e Alarme de Processos Parados</span>
                  </h3>
                  <p className="text-xs text-amber-850 font-bold max-w-3xl leading-relaxed">
                    Esta secção exibe de forma exclusiva todos os processos disciplinares ativos cuja tramitação se encontra paralisada há mais de um mês (30 dias) desde o último ato praticado. Pode eliminar o alarme para o reagendar automaticamente para daqui a 30 dias ou definir uma data específica personalizada.
                  </p>
                </div>
                <div className="bg-amber-100/65 px-4 py-3 rounded-xl border border-amber-200/50 text-center shrink-0 w-full md:w-auto">
                  <span className="text-2xl font-black text-amber-950 block leading-none">{alarmedProcessosCount}</span>
                  <span className="text-[10px] font-black text-amber-800 uppercase tracking-widest mt-1 block">Processos Alarmados</span>
                </div>
              </div>

              {/* Stats overview cards for the landing page */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-slate-50 border border-slate-150 p-4 rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">Total de Processos Ativos</span>
                    <span className="text-lg font-black text-slate-800 mt-1 block">{activeProcessos.length}</span>
                  </div>
                  <div className="p-2.5 bg-white text-slate-500 rounded-lg border border-slate-200">
                    <FolderClosed size={16} />
                  </div>
                </div>

                <div className="bg-amber-50/40 border border-amber-100 p-4 rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-black text-amber-600 uppercase tracking-wider block">Alarme Ativo</span>
                    <span className="text-lg font-black text-amber-800 mt-1 block">{alarmedProcessosCount}</span>
                  </div>
                  <div className="p-2.5 bg-white text-amber-600 rounded-lg border border-amber-150">
                    <AlertTriangle size={16} />
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-150 p-4 rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">Pendentes / Rascunhos</span>
                    <span className="text-lg font-black text-slate-800 mt-1 block">{draftCount}</span>
                  </div>
                  <div className="p-2.5 bg-white text-slate-500 rounded-lg border border-slate-200">
                    <FileText size={16} />
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-150 p-4 rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">Instrução Ativa</span>
                    <span className="text-lg font-black text-slate-800 mt-1 block">{activeInstructionCount}</span>
                  </div>
                  <div className="p-2.5 bg-white text-slate-500 rounded-lg border border-slate-200">
                    <Scale size={16} />
                  </div>
                </div>
              </div>

              {/* Alarmed Processes List */}
              {alarmedProcessosCount === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center max-w-xl mx-auto space-y-4">
                  <div className="w-16 h-16 bg-emerald-50 text-emerald-600 border border-emerald-100 rounded-full flex items-center justify-center mx-auto shadow-xs">
                    <CheckCircle size={32} />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-lg font-black text-slate-800 tracking-tight">Sem Alarmes Ativos</h4>
                    <p className="text-xs text-slate-500 font-bold leading-relaxed">
                      Excelente! Todos os processos disciplinares ativos registados no sistema encontram-se com a tramitação devidamente atualizada e em dia.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {alarmedProcessos.map((p, pIdx) => {
                    const lastActDate = getLastActionDate(p);
                    const daysStalled = Math.floor((Date.now() - lastActDate.getTime()) / (1000 * 60 * 60 * 24));
                    const alarmState = getProcessAlarmState(p);
                    const statusObj = getProcessStatus(p);

                    // Checklist data for Done / Left to do
                    const milestones = [
                      { name: 'Autuação', done: true, active: false },
                      { name: 'Instrução', done: !!p.iniciarInstrucao, active: p.iniciarInstrucao && !p.relatorioFinal && !p.acusaoRelatorioFinal },
                      { name: 'Acusação/Defesa', done: !!p.acusaoRelatorioFinal || !!p.relatorioFinal || !!p.acusaoApresentacaoDL || !!p.acusaoApresentacaoDefesa, active: p.conclusaoIndicios === 'existem' && !(p.acusaoRelatorioFinal || p.relatorioFinal) },
                      { name: 'Decisão', done: !!p.convocaoDecisao, active: (p.faseSeguinteParecer || p.faseSeguinteConvocacao) && !p.convocaoDecisao },
                      { name: 'Conclusão', done: p.arquivado || p.comunicacaoArguido, active: p.convocaoDecisao && !(p.arquivado || p.comunicacaoArguido) }
                    ];

                    return (
                      <div 
                        key={`${p.id || 'alarm'}-${pIdx}`} 
                        className="bg-white border-2 border-amber-100 rounded-2xl p-5 hover:border-amber-200 transition-all duration-150 shadow-3xs hover:shadow-2xs space-y-4 text-left"
                      >
                        {/* Process details line */}
                        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 border-b border-slate-100 pb-3">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-slate-400">#{p.id}</span>
                              <span className="font-mono font-black text-indigo-700 hover:underline cursor-pointer text-sm" onClick={() => setViewingProcess(p)}>
                                {p.numeroProcesso || `Processo Sem Número`}
                              </span>
                              <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${statusObj.bg}`}>
                                {statusObj.label}
                              </span>
                            </div>
                            <h4 className="text-base font-black text-slate-800">
                              Arguido: {p.nomeArguido} <span className="text-xs font-mono font-bold text-slate-400 ml-2">(NUIT: {p.nuitArguido || 'N/A'})</span>
                            </h4>
                          </div>

                          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 text-amber-800 rounded-lg border border-amber-100 text-xs font-black">
                            <Clock size={12} className="text-amber-600 animate-pulse" />
                            <span>Parado há {daysStalled} dias</span>
                          </div>
                        </div>

                        {/* Visual Checklist: What is done vs Left to do */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">Progresso do Processo (O que foi feito / O que falta)</span>
                            <span className="text-[10px] text-indigo-650 font-extrabold hover:underline cursor-pointer cursor-pointer" onClick={() => setViewingProcess(p)}>Visualizar na Linha de Tempo &rarr;</span>
                          </div>
                          
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                            {milestones.map((m, mIdx) => (
                              <div 
                                key={mIdx} 
                                className={`p-2.5 rounded-xl border text-center relative flex flex-col items-center justify-center min-h-[56px] ${
                                  m.done 
                                    ? 'bg-emerald-50 text-emerald-850 border-emerald-150' 
                                    : m.active 
                                      ? 'bg-amber-50 text-amber-850 border-amber-150 animate-pulse' 
                                      : 'bg-slate-50 text-slate-450 border-slate-200'
                                }`}
                              >
                                <span className="text-[10px] font-black leading-tight block">{m.name}</span>
                                <div className="mt-1 flex items-center justify-center">
                                  {m.done ? (
                                    <span className="text-[9px] bg-emerald-200 text-emerald-950 font-extrabold px-1.5 py-0.2 rounded-full uppercase scale-90">Feito</span>
                                  ) : m.active ? (
                                    <span className="text-[9px] bg-amber-200 text-amber-950 font-extrabold px-1.5 py-0.2 rounded-full uppercase scale-90">A Fazer</span>
                                  ) : (
                                    <span className="text-[9px] bg-slate-200/60 text-slate-500 font-bold px-1.5 py-0.2 rounded-full uppercase scale-90">Pendente</span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Timing and Alarms Detail lines */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50/75 border border-slate-150/70 p-3.5 rounded-xl text-xs font-bold text-slate-600">
                          <div className="space-y-1">
                            <p>Último ato praticado: <span className="text-slate-800 font-black font-mono">{lastActDate.toLocaleDateString('pt-PT')}</span></p>
                            <p>Data de registo do processo: <span className="text-slate-800 font-black font-mono">{p.dataProcesso ? new Date(p.dataProcesso).toLocaleDateString('pt-PT') : '-'}</span></p>
                          </div>
                          <div className="space-y-1">
                            <p className="flex items-center gap-1.5">
                              <span className="text-amber-700 font-extrabold">Alarme Ativo:</span>
                              <span className="text-slate-800 font-black">{alarmState.reason}</span>
                            </p>
                            {alarmState.nextAlarmDate && (
                              <p>Próxima verificação/vencimento: <span className="text-slate-800 font-black font-mono">{new Date(alarmState.nextAlarmDate).toLocaleDateString('pt-PT')}</span></p>
                            )}
                          </div>
                        </div>

                        {/* Action buttons panel */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <div className="flex gap-2">
                            <button
                              onClick={() => {
                                setAdjustingAlarmProcess(p);
                                setNewAlarmDate(alarmState.nextAlarmDate || '');
                              }}
                              className="px-3 py-2 bg-white hover:bg-amber-50 text-amber-700 hover:text-amber-900 border border-amber-200 hover:border-amber-300 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-1 shadow-2xs"
                            >
                              <Calendar size={13} />
                              <span>Alterar data de alarme</span>
                            </button>

                            <button
                              onClick={() => handleEliminateAlarm(p)}
                              className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-650 hover:text-slate-800 border border-slate-200 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-1 shadow-2xs"
                            >
                              <BellOff size={13} />
                              <span>Eliminar alarme (30 dias)</span>
                            </button>
                          </div>

                          <div className="flex gap-2">
                            <button
                              onClick={() => setViewingProcess(p)}
                              className="px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 hover:text-indigo-800 transition rounded-xl text-xs font-black cursor-pointer shadow-xs flex items-center gap-1"
                            >
                              <Eye size={13} />
                              <span>Ver Linha de Tempo</span>
                            </button>

                            <button
                              onClick={() => handleResume(p.id!)}
                              className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white transition rounded-xl text-xs font-black cursor-pointer shadow-sm flex items-center gap-1"
                            >
                              <Play size={13} />
                              <span>Continuar Tramitação</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* NEW: Processos Pendentes e Rascunhos de Tramitação */}
              {(() => {
                const pendingProcessos = activeProcessos.filter((p) => !p.arquivado && !p.comunicacaoArguido);
                return (
                  <div className="pt-6 border-t border-slate-200 mt-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                      <div>
                        <h3 className="text-lg font-black text-slate-800 tracking-tight flex items-center gap-2">
                          <FolderClosed className="text-indigo-650" size={20} />
                          <span>Recuperação Rápida de Processos em Curso</span>
                        </h3>
                        <p className="text-xs text-slate-500 font-bold leading-relaxed mt-0.5">
                          Continue a tramitação de qualquer processo pendente ou rascunho ativo imediatamente a partir do último ponto em que foi salvo.
                        </p>
                      </div>
                      <div className="bg-slate-150/70 text-slate-700 px-3 py-1 text-xs font-black rounded-lg border border-slate-200 inline-self-start sm:self-center">
                        {pendingProcessos.length} em curso
                      </div>
                    </div>

                    {pendingProcessos.length === 0 ? (
                      <div className="bg-slate-50/40 border border-slate-200 rounded-2xl p-8 text-center max-w-xl mx-auto text-slate-400">
                        <CheckCircle size={28} className="mx-auto text-slate-350 mb-2" />
                        <p className="text-sm font-bold">Nenhum processo pendente de tramitação no momento.</p>
                      </div>
                    ) : (
                      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-3xs">
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-slate-50 text-slate-400 font-black uppercase border-b border-slate-200 tracking-wider">
                                <th className="p-3">N.º Processo</th>
                                <th className="p-3">Arguido / Cargo</th>
                                <th className="p-3">Último Ato Praticado</th>
                                <th className="p-3">Fase Corrente</th>
                                <th className="p-3 text-right">Ações Rápidas</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-150 font-bold text-slate-700">
                              {pendingProcessos.map((p, pIdx) => {
                                const statusObj = getProcessStatus(p);
                                const lastActDate = getLastActionDate(p);
                                return (
                                  <tr key={`pending-${p.id || 'draft'}-${pIdx}`} className="hover:bg-slate-50/50 transition">
                                    <td className="p-3">
                                      <span 
                                        className="font-mono font-black text-indigo-700 hover:underline cursor-pointer"
                                        onClick={() => setViewingProcess(p)}
                                      >
                                        {p.numeroProcesso || `Sem Número (#${p.id})`}
                                      </span>
                                    </td>
                                    <td className="p-3">
                                      <div className="font-extrabold text-slate-800 text-sm">{p.nomeArguido}</div>
                                      <div className="text-[10px] text-slate-450 font-bold uppercase mt-0.5">{p.cargoArguido || 'Arguido'}</div>
                                    </td>
                                    <td className="p-3 text-slate-550 font-mono font-semibold">
                                      {lastActDate.toLocaleDateString('pt-PT')}
                                    </td>
                                    <td className="p-3">
                                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${statusObj.bg}`}>
                                        {statusObj.label}
                                      </span>
                                    </td>
                                    <td className="p-3 text-right">
                                      <div className="flex justify-end gap-1.5">
                                        <button
                                          onClick={() => setViewingProcess(p)}
                                          className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 text-slate-750 hover:bg-slate-100 transition rounded-lg text-[11px] font-black cursor-pointer"
                                        >
                                          Ver Timeline
                                        </button>
                                        <button
                                          onClick={() => handleResume(p.id!)}
                                          className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white transition rounded-lg text-[11px] font-black cursor-pointer shadow-3xs flex items-center gap-1"
                                        >
                                          <Play size={10} fill="currentColor" />
                                          <span>Retomar</span>
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {/* Tab 1: Estatísticas (Estatísticas de processos) */}
          {selectedTab === 'estatistica' && (() => {
            const filteredProcs = getFilteredStatsProcessos();
            const tot = filteredProcs.length;
            const pend = filteredProcs.filter(p => p.status === 'draft').length;
            const inst = filteredProcs.filter(p => p.iniciarInstrucao && !p.arquivado).length;
            const arq = filteredProcs.filter(p => p.arquivado).length;
            const sanc = filteredProcs.filter(p => p.convocaoDecisao === 'sancoes').length;

            // Group by cargoArguido
            const juizesCount = filteredProcs.filter(p => p.cargoArguido === 'juiz').length;
            const oficiaisCount = filteredProcs.filter(p => p.cargoArguido === 'oficial').length;
            const assistentesCount = filteredProcs.filter(p => p.cargoArguido === 'assistente').length;
            const outrosCargoCount = tot - (juizesCount + oficiaisCount + assistentesCount);

            // Group by tipoFacto
            const fatosMap: Record<string, number> = {};
            filteredProcs.forEach(p => {
              const k = p.tipoFacto || 'Não especificado';
              fatosMap[k] = (fatosMap[k] || 0) + 1;
            });

            // Group by Instructor
            const instMap: Record<string, number> = {};
            filteredProcs.forEach(p => {
              const name = p.instrutorNome || 'Sem instrutor atribuído';
              instMap[name] = (instMap[name] || 0) + 1;
            });

            // Durations
            const durations = filteredProcs.map(p => ({
              proc: p,
              days: getProcessDurationDays(p)
            }));
            const avgDuration = durations.length > 0 
              ? Math.round(durations.reduce((acc, d) => acc + d.days, 0) / durations.length) 
              : 0;

            const longest = [...durations].sort((a, b) => b.days - a.days).slice(0, 15);
            const shortest = [...durations].sort((a, b) => a.days - b.days).slice(0, 15);

            // Calculate Bottleneck stats
            const getBottleneckStats = () => {
              const phaseMap: Record<string, {
                totalDays: number;
                maxDays: number;
                durations: number[];
                details: Array<{
                  processId: number;
                  processNum: string;
                  defendant: string;
                  days: number;
                }>;
              }> = {};

              const todayMs = Date.now();

              filteredProcs.forEach(p => {
                if (!p.datasAtos) return;

                // Extract all valid dates
                const acts = Object.entries(p.datasAtos)
                  .map(([key, dateStr]) => {
                    const time = new Date(dateStr as string).getTime();
                    return { key, time, dateStr };
                  })
                  .filter(act => !isNaN(act.time))
                  .sort((a, b) => a.time - b.time);

                if (acts.length === 0) return;

                // Check if process is completed
                const isCompleted = p.arquivado || p.comunicacaoArguido || !!p.datasAtos['fase_comunicacao_arguido_doc'] || (p.status === 'saved' && p.step === 8);

                for (let i = 0; i < acts.length; i++) {
                  const currentAct = acts[i];
                  let durationMs = 0;

                  if (i < acts.length - 1) {
                    // Time until the next act
                    const nextAct = acts[i + 1];
                    durationMs = nextAct.time - currentAct.time;
                  } else {
                    // Last act: if not completed, time spent until today (or updatedAt)
                    if (!isCompleted) {
                      durationMs = todayMs - currentAct.time;
                    } else {
                      // Completed: no more time accumulates after the final act
                      durationMs = 0;
                    }
                  }

                  const days = Math.max(0, Math.round(durationMs / (24 * 3600 * 1000)));

                  const key = currentAct.key;
                  if (!phaseMap[key]) {
                    phaseMap[key] = { totalDays: 0, maxDays: 0, durations: [], details: [] };
                  }

                  phaseMap[key].totalDays += days;
                  phaseMap[key].durations.push(days);
                  if (days > phaseMap[key].maxDays) {
                    phaseMap[key].maxDays = days;
                  }
                  phaseMap[key].details.push({
                    processId: p.id || 0,
                    processNum: p.numeroProcesso || `ID #${p.id}`,
                    defendant: p.nomeArguido,
                    days: days
                  });
                }
              });

              // Convert to array and map to human-readable labels
              const statsList = Object.entries(phaseMap).map(([key, data]) => {
                const label = actNames[key] || `Fase: ${key}`;
                const processCount = data.durations.length;
                const avgDays = processCount > 0 ? Math.round(data.totalDays / processCount) : 0;

                // Sort details to show the worst bottlenecks first
                const sortedDetails = data.details.sort((a, b) => b.days - a.days);

                return {
                  key,
                  label,
                  totalDays: data.totalDays,
                  avgDays,
                  maxDays: data.maxDays,
                  processCount,
                  details: sortedDetails
                };
              });

              // Sort by average days descending to highlight the biggest bottlenecks
              return statsList.sort((a, b) => b.avgDays - a.avgDays);
            };

            const bottleneckStats = getBottleneckStats();

            return (
              <div className="p-6 space-y-8 animate-in fade-in duration-300">
                {/* Header controls */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-50 border border-slate-200 p-5 rounded-2xl">
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Intervalo:</span>
                      <input 
                        type="date"
                        value={statsStartDate}
                        onChange={(e) => setStatsStartDate(e.target.value)}
                        className="p-2 text-xs font-bold bg-white border border-slate-200 rounded-lg focus:outline-indigo-600 cursor-pointer text-slate-705"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">até:</span>
                      <input 
                        type="date"
                        value={statsEndDate}
                        onChange={(e) => setStatsEndDate(e.target.value)}
                        className="p-2 text-xs font-bold bg-white border border-slate-200 rounded-lg focus:outline-indigo-600 cursor-pointer text-slate-705"
                      />
                    </div>
                    {(statsStartDate || statsEndDate) && (
                      <button 
                        onClick={() => { setStatsStartDate(''); setStatsEndDate(''); }}
                        className="text-xs text-red-650 font-bold hover:underline cursor-pointer"
                      >
                        Limpar Filtros
                      </button>
                    )}
                  </div>

                  <button
                    onClick={exportStatsToPdf}
                    className="flex items-center justify-center gap-2 px-4 py-2 bg-indigo-700 hover:bg-indigo-800 text-white font-extrabold text-xs rounded-xl cursor-pointer transition shadow-xs"
                  >
                    <Download size={14} />
                    <span>Exportar PDF</span>
                  </button>
                </div>

                {tot === 0 ? (
                  <div className="p-16 text-center border border-dashed border-slate-200 rounded-2xl text-slate-400">
                    <TrendingUp size={48} className="mx-auto text-slate-300 mb-3" />
                    <h4 className="text-base font-bold text-slate-650">Sem registos no período selecionado</h4>
                    <p className="text-xs mt-1 text-slate-400 max-w-sm mx-auto">
                      Não existem processos ou atualizações no intervalo de datas selecionado. Altere os filtros ou adicione novos processos no CSMJ.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* KPI Dashboard */}
                    <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                      <div className="bg-white border border-slate-200 p-4.5 rounded-2xl shadow-xs">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Total Filtrados</span>
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-2xl font-black text-slate-800">{tot}</span>
                          <span className="text-[10px] text-slate-450 font-semibold">processos</span>
                        </div>
                      </div>

                      <div className="bg-amber-50/45 border border-amber-200 p-4.5 rounded-2xl shadow-xs">
                        <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider block mb-1">Pendentes</span>
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-2xl font-black text-amber-900">{pend}</span>
                          <span className="text-[10px] text-amber-700/80 font-semibold">em curso</span>
                        </div>
                      </div>

                      <div className="bg-green-50/45 border border-green-200 p-4.5 rounded-2xl shadow-xs">
                        <span className="text-[10px] font-bold text-green-800 uppercase tracking-wider block mb-1">Instrução Ativa</span>
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-2xl font-black text-green-900">{inst}</span>
                          <span className="text-[10px] text-green-700/80 font-semibold">em curso</span>
                        </div>
                      </div>

                      <div className="bg-slate-50 border border-slate-200 p-4.5 rounded-2xl shadow-xs">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">Arquivados</span>
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-2xl font-black text-slate-800">{arq}</span>
                          <span className="text-[10px] text-slate-450 font-semibold">concluídos</span>
                        </div>
                      </div>

                      <div className="bg-rose-50/45 border border-rose-250 p-4.5 rounded-2xl shadow-xs col-span-2 lg:col-span-1">
                        <span className="text-[10px] font-bold text-rose-800 uppercase tracking-wider block mb-1">Sanções Aplicadas</span>
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-2xl font-black text-rose-900">{sanc}</span>
                          <span className="text-[10px] text-rose-700/80 font-semibold">decisões</span>
                        </div>
                      </div>
                    </div>

                    {/* Breakdown Graphs (Grid) */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {/* Left: Defendant Cargo Breakdown */}
                      <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-xs space-y-4">
                        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                          <Users size={16} className="text-indigo-600" />
                          <h4 className="text-sm font-black text-slate-850 uppercase tracking-wider">Distribuição por Cargo do Arguido</h4>
                        </div>

                        <div className="space-y-4 pt-1">
                          {/* Juízes */}
                          <div>
                            <div className="flex justify-between text-xs font-bold text-slate-600 mb-1">
                              <span>Juiz de Direito</span>
                              <span>{juizesCount} ({tot > 0 ? Math.round((juizesCount / tot) * 100) : 0}%)</span>
                            </div>
                            <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                              <div className="bg-indigo-650 h-full rounded-full" style={{ width: `${tot > 0 ? (juizesCount / tot) * 100 : 0}%` }} />
                            </div>
                          </div>

                          {/* Oficiais */}
                          <div>
                            <div className="flex justify-between text-xs font-bold text-slate-600 mb-1">
                              <span>Oficial de Justiça</span>
                              <span>{oficiaisCount} ({tot > 0 ? Math.round((oficiaisCount / tot) * 100) : 0}%)</span>
                            </div>
                            <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                              <div className="bg-amber-500 h-full rounded-full" style={{ width: `${tot > 0 ? (oficiaisCount / tot) * 100 : 0}%` }} />
                            </div>
                          </div>

                          {/* Assistentes */}
                          <div>
                            <div className="flex justify-between text-xs font-bold text-slate-600 mb-1">
                              <span>Assistente de Oficial de Justiça</span>
                              <span>{assistentesCount} ({tot > 0 ? Math.round((assistentesCount / tot) * 100) : 0}%)</span>
                            </div>
                            <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                              <div className="bg-teal-500 h-full rounded-full" style={{ width: `${tot > 0 ? (assistentesCount / tot) * 100 : 0}%` }} />
                            </div>
                          </div>

                          {/* Outros */}
                          {outrosCargoCount > 0 && (
                            <div>
                              <div className="flex justify-between text-xs font-bold text-slate-600 mb-1">
                                <span>Outros / Não declarados</span>
                                <span>{outrosCargoCount} ({tot > 0 ? Math.round((outrosCargoCount / tot) * 100) : 0}%)</span>
                              </div>
                              <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                                <div className="bg-slate-400 h-full rounded-full" style={{ width: `${tot > 0 ? (outrosCargoCount / tot) * 100 : 0}%` }} />
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Right: Meio de Conhecimento dos Factos */}
                      <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-xs space-y-4">
                        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                          <Scale size={16} className="text-indigo-600" />
                          <h4 className="text-sm font-black text-slate-850 uppercase tracking-wider">Conhecimento dos Factos</h4>
                        </div>

                        <div className="space-y-3.5 max-h-[220px] overflow-y-auto pr-1">
                          {Object.entries(fatosMap).map(([tipo, count]) => {
                            const pct = tot > 0 ? Math.round((count / tot) * 100) : 0;
                            return (
                              <div key={tipo}>
                                <div className="flex justify-between text-xs font-bold text-slate-600 mb-1">
                                  <span className="truncate max-w-[280px]" title={tipo}>{tipo}</span>
                                  <span>{count} ({pct}%)</span>
                                </div>
                                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                                  <div className="bg-indigo-400 h-full rounded-full" style={{ width: `${pct}%` }} />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Breakdown by Instructor & Average Duration */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {/* Instructor distribution */}
                      <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-xs space-y-4">
                        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                          <UserCheck size={16} className="text-indigo-600" />
                          <h4 className="text-sm font-black text-slate-850 uppercase tracking-wider">Por Instrutor de Processo</h4>
                        </div>

                        <div className="space-y-3 pt-1">
                          {Object.entries(instMap).map(([name, count]) => {
                            const pct = tot > 0 ? Math.round((count / tot) * 100) : 0;
                            return (
                              <div key={name}>
                                <div className="flex justify-between text-xs font-bold text-slate-600 mb-1">
                                  <span className="font-extrabold">{name}</span>
                                  <span>{count} proc. ({pct}%)</span>
                                </div>
                                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                                  <div className="bg-slate-700 h-full rounded-full" style={{ width: `${pct}%` }} />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Process duration metrics */}
                      <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-xs space-y-4">
                        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                          <Clock size={16} className="text-indigo-600" />
                          <h4 className="text-sm font-black text-slate-850 uppercase tracking-wider">Duração Média dos Processos</h4>
                        </div>

                        <div className="flex items-center justify-between gap-6 bg-slate-50 p-4.5 rounded-2xl border border-slate-150">
                          <div>
                            <p className="text-xs font-bold text-slate-500 uppercase">Tempo médio de instrução</p>
                            <span className="text-3xl font-black text-slate-850">{avgDuration}</span>
                            <span className="text-sm font-bold text-slate-500 ml-1.5">dias corridos</span>
                          </div>
                          <div className="p-3 bg-indigo-50 text-indigo-700 rounded-xl">
                            <Clock size={28} />
                          </div>
                        </div>

                        <p className="text-[11px] text-slate-450 font-semibold leading-relaxed">
                          💡 Calculado com base na diferença entre o primeiro ato registrado em data picker e a conclusão ou atualização mais recente do processo.
                        </p>
                      </div>
                    </div>

                    {/* NEW: Bottleneck & Obstacles Analysis (Gargalos) */}
                    <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-xs space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                        <div className="flex items-center gap-2">
                          <Hourglass size={18} className="text-amber-600 animate-pulse" />
                          <div>
                            <h4 className="text-sm font-black text-slate-850 uppercase tracking-wider">
                              Análise de Entraves e Gargalos (Tempo por Fase)
                            </h4>
                            <p className="text-[10px] text-slate-400 font-semibold mt-0.5">
                              Identifica as fases onde os processos permanecem parados por mais tempo
                            </p>
                          </div>
                        </div>

                        {/* Metric Selection Toggle */}
                        {bottleneckStats.length > 0 && (
                          <div className="flex bg-slate-100 p-1 rounded-xl">
                            <button
                              onClick={() => setBottleneckMetric('avg')}
                              className={`px-3 py-1 text-[11px] font-bold rounded-lg transition-all ${
                                bottleneckMetric === 'avg'
                                  ? 'bg-white text-slate-800 shadow-2xs'
                                  : 'text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              Tempo Médio
                            </button>
                            <button
                              onClick={() => setBottleneckMetric('max')}
                              className={`px-3 py-1 text-[11px] font-bold rounded-lg transition-all ${
                                bottleneckMetric === 'max'
                                  ? 'bg-white text-slate-800 shadow-2xs'
                                  : 'text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              Tempo Máximo (Pior Caso)
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="p-4 bg-slate-50 border border-slate-150 rounded-xl flex items-start gap-3">
                        <Info size={16} className="text-indigo-600 shrink-0 mt-0.5" />
                        <div className="text-[11px] text-slate-650 leading-relaxed font-medium">
                          <p>
                            <strong>Como é calculado:</strong> Esta análise calcula o tempo que os processos passam parados em cada fase. 
                            O tempo decorrido entre duas datas de atos consecutivas (ex: entre Autuação e Relatório do Diretor) é atribuído à fase anterior (onde o processo ficou aguardando o próximo passo).
                          </p>
                          <p className="mt-1 text-slate-450">
                            Para processos em curso, o tempo da última fase registada acumula até ao dia de hoje (1 de julho de 2026). Processos arquivados ou finalizados não acumulam tempo após o ato de encerramento.
                          </p>
                        </div>
                      </div>

                      {bottleneckStats.length === 0 ? (
                        <div className="p-8 text-center border border-dashed border-slate-200 rounded-xl text-slate-450">
                          <AlertTriangle size={32} className="mx-auto text-amber-500/80 mb-2" />
                          <h5 className="text-xs font-bold text-slate-700">Sem dados suficientes para mapear entraves</h5>
                          <p className="text-[11px] mt-1 text-slate-400 max-w-md mx-auto">
                            Para gerar este gráfico, é necessário que os processos tenham pelo menos duas datas de atos registadas no cronograma.
                            Edite um processo e registe datas de atos nos checkboxes das várias fases para alimentar esta estatística.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-4 pt-2">
                          {bottleneckStats.map((phase) => {
                            const val = bottleneckMetric === 'avg' ? phase.avgDays : phase.maxDays;
                            
                            // Find the global maximum of current metric to scale the bar lengths proportionally
                            const maxVal = Math.max(...bottleneckStats.map(p => bottleneckMetric === 'avg' ? p.avgDays : p.maxDays), 1);
                            const pct = Math.max(3, Math.round((val / maxVal) * 100));

                            // Color scale based on delay severity
                            let barColor = 'bg-emerald-500';
                            let textColor = 'text-emerald-700';
                            if (val > 90) {
                              barColor = 'bg-rose-500';
                              textColor = 'text-rose-700';
                            } else if (val > 30) {
                              barColor = 'bg-amber-500';
                              textColor = 'text-amber-700';
                            }

                            const isExpanded = expandedBottleneckPhase === phase.key;

                            return (
                              <div 
                                key={phase.key} 
                                className={`p-3 rounded-xl border border-transparent transition-all ${
                                  isExpanded ? 'bg-slate-50/80 border-slate-200 shadow-2xs' : 'hover:bg-slate-50/40'
                                }`}
                              >
                                {/* Bar Row */}
                                <div 
                                  onClick={() => setExpandedBottleneckPhase(isExpanded ? null : phase.key)}
                                  className="flex items-center justify-between gap-4 cursor-pointer select-none"
                                >
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 mb-1.5">
                                      <span className="text-xs font-black text-slate-750 truncate" title={phase.label}>
                                        {phase.label}
                                      </span>
                                      <span className="text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded-sm font-semibold whitespace-nowrap">
                                        {phase.processCount} {phase.processCount === 1 ? 'processo' : 'processos'}
                                      </span>
                                    </div>
                                    
                                    {/* The Horizontal Bar */}
                                    <div className="w-full bg-slate-100 h-3 rounded-full overflow-hidden">
                                      <div 
                                        className={`${barColor} h-full rounded-full transition-all duration-500 ease-out`} 
                                        style={{ width: `${pct}%` }} 
                                      />
                                    </div>
                                  </div>

                                  {/* Metrics values block */}
                                  <div className="text-right shrink-0">
                                    <div className={`text-sm font-black ${textColor}`}>
                                      {val} {val === 1 ? 'dia' : 'dias'}
                                    </div>
                                    <div className="text-[9px] font-extrabold text-slate-400 uppercase tracking-wider flex items-center justify-end gap-1 mt-0.5">
                                      <span>Ver Detalhes</span>
                                      {isExpanded ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
                                    </div>
                                  </div>
                                </div>

                                {/* Expanded Detail Drawer */}
                                {isExpanded && (
                                  <div className="mt-3.5 pt-3.5 border-t border-dashed border-slate-200 animate-in slide-in-from-top-2 duration-250">
                                    <div className="flex items-center justify-between mb-2">
                                      <span className="text-[10px] font-black text-slate-450 uppercase tracking-wider">
                                        Processos mais retidos nesta fase:
                                      </span>
                                      <span className="text-[9px] text-slate-400 font-medium">
                                        Média: {phase.avgDays} dias | Máximo: {phase.maxDays} dias
                                      </span>
                                    </div>
                                    
                                    <div className="space-y-1.5">
                                      {(() => {
                                        const showAll = !!showMorePhases[phase.key];
                                        const displayedDetails = showAll ? phase.details : phase.details.slice(0, 10);
                                        const totalCount = phase.details.length;
                                        const remainingCount = totalCount - 10;

                                        return (
                                          <>
                                            {displayedDetails.map((detail, idx) => (
                                              <div 
                                                key={`${detail.processId}-${idx}`}
                                                className="flex items-center justify-between p-2 bg-white border border-slate-150 rounded-lg text-[11px]"
                                              >
                                                <div className="flex items-center gap-2">
                                                  <span className="font-extrabold text-indigo-600">
                                                    {detail.processNum}
                                                  </span>
                                                  <span className="text-slate-400">|</span>
                                                  <span className="text-slate-650 font-semibold truncate max-w-[200px]" title={detail.defendant}>
                                                    {detail.defendant}
                                                  </span>
                                                </div>
                                                <span className="font-extrabold text-slate-700 font-mono">
                                                  {detail.days} {detail.days === 1 ? 'dia' : 'dias'}
                                                </span>
                                              </div>
                                            ))}
                                            
                                            {totalCount > 10 && (
                                              <div className="text-center pt-2">
                                                <button
                                                  type="button"
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    setShowMorePhases(prev => ({ ...prev, [phase.key]: !showAll }));
                                                  }}
                                                  className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold inline-flex items-center justify-center gap-1 py-1 px-3 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors cursor-pointer"
                                                >
                                                  {showAll ? (
                                                    <>
                                                      Ver apenas 10 processos <ChevronUp size={12} />
                                                    </>
                                                  ) : (
                                                    <>
                                                      Ver mais {remainingCount} {remainingCount === 1 ? 'processo' : 'processos'} (todos) <ChevronDown size={12} />
                                                    </>
                                                  )}
                                                </button>
                                              </div>
                                            )}
                                          </>
                                        );
                                      })()}
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Longest & Shortest Duration Tables (Togglable / side by side) */}
                    <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-xs">
                      <div className="px-5 py-4 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2">
                          <TrendingUp size={16} className="text-indigo-600" />
                          <h4 className="text-sm font-black text-slate-850 uppercase tracking-wider">Historial de Tempos de Resposta</h4>
                        </div>
                        <span className="text-xs font-bold text-slate-400">Top 15 por Velocidade de Conclusão</span>
                      </div>

                      <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-slate-150">
                        {/* Longest Processes */}
                        <div className="p-5 space-y-3">
                          <div className="flex items-center gap-1.5 text-xs font-black text-rose-700 uppercase tracking-wider">
                            <ArrowUpRight size={14} />
                            <span>15 Processos com maior duração</span>
                          </div>

                          <div className="overflow-x-auto font-sans">
                            <table className="w-full text-left text-xs border-collapse">
                              <thead>
                                <tr className="border-b border-slate-150 text-[10px] font-bold text-slate-400 uppercase">
                                  <th className="pb-2">N.º Processo</th>
                                  <th className="pb-2">Arguido</th>
                                  <th className="pb-2 text-right">Duração</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 text-slate-650 font-semibold">
                                {longest.map((item) => (
                                  <tr key={item.proc.id} className="hover:bg-slate-50/60 transition-colors">
                                    <td className="py-2.5 font-bold text-indigo-600">{item.proc.numeroProcesso || `ID #${item.proc.id}`}</td>
                                    <td className="py-2.5 truncate max-w-[160px]" title={item.proc.nomeArguido}>{item.proc.nomeArguido}</td>
                                    <td className="py-2.5 text-right text-rose-650 font-bold">{item.days} dias</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>

                        {/* Shortest Processes */}
                        <div className="p-5 space-y-3">
                          <div className="flex items-center gap-1.5 text-xs font-black text-teal-700 uppercase tracking-wider">
                            <ArrowDownRight size={14} />
                            <span>15 Processos com menor duração</span>
                          </div>

                          <div className="overflow-x-auto font-sans">
                            <table className="w-full text-left text-xs border-collapse">
                              <thead>
                                <tr className="border-b border-slate-150 text-[10px] font-bold text-slate-400 uppercase">
                                  <th className="pb-2">N.º Processo</th>
                                  <th className="pb-2">Arguido</th>
                                  <th className="pb-2 text-right">Duração</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 text-slate-650 font-semibold">
                                {shortest.map((item) => (
                                  <tr key={item.proc.id} className="hover:bg-slate-50/60 transition-colors">
                                    <td className="py-2.5 font-bold text-indigo-600">{item.proc.numeroProcesso || `ID #${item.proc.id}`}</td>
                                    <td className="py-2.5 truncate max-w-[160px]" title={item.proc.nomeArguido}>{item.proc.nomeArguido}</td>
                                    <td className="py-2.5 text-right text-teal-650 font-bold">{item.days} dias</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })()}

          {/* Tab 2: Dynamic Search (Pesquisar processos) */}
          {selectedTab === 'pesquisa' && (
            <div className="p-6 space-y-6">
              
              {/* Filter controls */}
              <div className="flex flex-col sm:flex-row gap-4 items-stretch sm:items-center justify-between">
                <div className="relative flex-1">
                  <Search size={18} className="absolute left-4 top-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Pesquisar por arguido, NUIT, local, tribunal ou via..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-600 focus:outline-none rounded-xl transition text-sm font-semibold text-slate-705"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <select
                    value={cargoFilter}
                    onChange={(e) => setCargoFilter(e.target.value as any)}
                    className="p-3 bg-white border border-slate-200 text-slate-700 text-xs font-black rounded-xl focus:border-indigo-600 focus:outline-none cursor-pointer shadow-2xs"
                  >
                    <option value="all">Qualquer Tipo de Arguido</option>
                    <option value="juiz">Juízes</option>
                    <option value="oficial">Oficiais de Justiça</option>
                    <option value="assistente">Assistentes de Oficial de Justiça</option>
                  </select>

                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as any)}
                    className="p-3 bg-white border border-slate-200 text-slate-700 text-xs font-black rounded-xl focus:border-indigo-600 focus:outline-none cursor-pointer shadow-2xs"
                  >
                    <option value="all">Qualquer Estado / Fase</option>
                    <option value="autuacao">Cap. I: Fase de Autuação</option>
                    <option value="instrucao">Cap. II: Fase de Instrução</option>
                    <option value="decisao">Cap. III: Fase da Decisão</option>
                    <option value="revisao">Cap. IV: Fase de Revisão</option>
                    <option value="findo">Findo</option>
                  </select>
                </div>
              </div>

              {/* Serach output */}
              {filteredProcessos.length === 0 ? (
                <div className="p-12 text-center text-slate-400">
                  <Search size={32} className="mx-auto text-slate-300 mb-2" />
                  <p className="text-sm font-bold">Nenhum resultado filtrado para a sua pesquisa</p>
                  <p className="text-xs mt-0.5 text-slate-400">Tente ajustar as palavras-chave ou remover o filtro de estado.</p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left border-collapse min-w-[600px] text-xs">
                    <thead>
                      <tr className="bg-slate-50 text-slate-400 font-extrabold uppercase border-b border-slate-200 tracking-wider">
                        <th className="p-4">Cód</th>
                        <th className="p-4">N.º Processo</th>
                        <th className="p-4">Data do Processo</th>
                        <th className="p-4">Nome do Arguido</th>
                        <th className="p-4">NUIT</th>
                        <th className="p-4">Via de Conhecimento</th>
                        <th className="p-4">Estado</th>
                        <th className="p-4 text-center">Ficheiros</th>
                        <th className="p-4 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-150 font-semibold text-slate-700">
                      {filteredProcessos.map((p, idx) => {
                        const anexosSearchMap = (p.anexos || {}) as Record<string, any[]>;
                        const count = Object.values(anexosSearchMap).reduce((acc, cur) => acc + (cur?.length || 0), 0);
                        return (
                          <tr 
                            key={`${p.id || 'filtered'}-${idx}`} 
                            onClick={() => setViewingProcess(p)}
                            className="hover:bg-slate-50/50 cursor-pointer transition"
                          >
                            <td className="p-4 font-mono font-bold text-slate-400">#{p.id}</td>
                            <td className="p-4 font-bold text-indigo-700 font-mono">{p.numeroProcesso || '-'}</td>
                            <td className="p-4 font-mono text-slate-600">{p.dataProcesso ? new Date(p.dataProcesso).toLocaleDateString('pt-PT') : '-'}</td>
                            <td className="p-4 font-black text-slate-800 text-sm">{p.nomeArguido}</td>
                            <td className="p-4 font-mono">{p.nuitArguido || 'N/A'}</td>
                            <td className="p-4">{p.tipoFacto}</td>
                            <td className="p-4">
                              {(() => {
                                const statusObj = getProcessStatus(p);
                                return (
                                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase border ${statusObj.bg}`}>
                                    {statusObj.label}
                                  </span>
                                );
                              })()}
                            </td>
                            <td className="p-4 text-center">
                              {count > 0 ? (
                                <span className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 text-slate-600 rounded-md text-[10px] font-black">
                                  <FileText size={10} />
                                  {count} docs
                                </span>
                              ) : (
                                <span className="text-slate-300">-</span>
                              )}
                            </td>
                            <td className="p-4 text-right" onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  onClick={() => setNotesModalData({ processo: p })}
                                  className="group relative px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 hover:text-indigo-800 transition rounded-lg text-[11px] font-black cursor-pointer shadow-xs flex items-center gap-1"
                                >
                                  <MessageSquare size={12} />
                                  <span>Notas</span>
                                  {p.notes && p.notes.length > 0 && (
                                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-[9px] font-bold text-white">
                                      {p.notes.length}
                                    </span>
                                  )}

                                  {/* Tooltip Popover */}
                                  <div className="absolute bottom-full mb-2 right-0 w-72 md:w-80 bg-slate-900 text-white text-xs rounded-xl shadow-xl p-3 text-left pointer-events-none invisible opacity-0 group-hover:visible group-hover:opacity-100 transition-all duration-200 z-50 border border-slate-800">
                                    <div className="font-extrabold text-[10px] uppercase tracking-wider text-indigo-400 mb-2 pb-1 border-b border-slate-800 flex justify-between items-center">
                                      <span>Anotações / Notas</span>
                                      <span className="text-[9px] text-slate-400 normal-case font-medium">Clique para abrir</span>
                                    </div>
                                    {!p.notes || p.notes.length === 0 ? (
                                      <p className="text-[11px] text-slate-400 font-medium italic">Nenhuma nota registada neste processo. Clique para registar.</p>
                                    ) : (
                                      <div className="max-h-40 overflow-y-auto space-y-2 pr-1">
                                        {p.notes.map((note, noteIdx) => (
                                          <div key={`${note.id || 'note'}-${noteIdx}`} className="text-[11px] leading-relaxed border-b border-slate-800/50 pb-1.5 last:border-0 last:pb-0">
                                            <p className="text-slate-200 font-semibold text-wrap break-words">{note.text}</p>
                                            <div className="flex justify-between items-center text-[9px] text-slate-500 font-bold mt-1">
                                              <span className="truncate max-w-[120px]">{note.author}</span>
                                              <span>{new Date(note.createdAt).toLocaleDateString('pt-PT')}</span>
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                    <div className="absolute top-full right-4 -mt-1 w-2.5 h-2.5 bg-slate-900 border-r border-b border-slate-800 rotate-45" />
                                  </div>
                                </button>

                                <button
                                  onClick={() => setViewingProcess(p)}
                                  className="px-2.5 py-1.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition rounded-lg text-[11px] font-black cursor-pointer shadow-xs"
                                >
                                  Ver Timeline
                                </button>

                                {(p.arquivado || p.comunicacaoArguido) && !p.revisaoAtiva && (
                                  <button
                                    onClick={async (e) => {
                                      e.stopPropagation();
                                      const updated = {
                                        ...p,
                                        revisaoAtiva: true,
                                        revisaoArquivada: false,
                                        updatedAt: Date.now()
                                      };
                                      await db.processos.put(updated);
                                      setViewingProcess(updated);
                                      loadProcesses();
                                    }}
                                    className="px-2.5 py-1.5 bg-indigo-50 border border-indigo-200 text-indigo-750 hover:bg-indigo-100 transition rounded-lg text-[11px] font-black cursor-pointer shadow-xs flex items-center gap-1"
                                  >
                                    <Scale size={11} />
                                    <span>Revisão</span>
                                  </button>
                                )}
                                
                                {p.status === 'draft' && (
                                  <button
                                    onClick={() => handleResume(p.id!)}
                                    className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white transition rounded-lg text-[11px] font-black cursor-pointer"
                                  >
                                    Continuar
                                  </button>
                                )}

                                <button
                                  onClick={(e) => handleDeleteProcess(p.id!, e)}
                                  className="p-1 px-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Tab 3: Actors Database (Administração) */}
          {selectedTab === 'atores' && (
            <div className="p-6 space-y-8">
              {selectedCadastroActor ? (
                /* Ficha de Cadastro Section */
                <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6 shadow-3xs">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-slate-200 pb-4 gap-4">
                    <div>
                      <button
                        onClick={() => setSelectedCadastroActor(null)}
                        className="text-xs font-black text-indigo-700 hover:text-indigo-900 transition flex items-center gap-1.5 cursor-pointer uppercase tracking-wider mb-2"
                      >
                        &larr; Voltar para a Administração
                      </button>
                      <h2 className="text-xl font-black text-slate-800 tracking-tight flex items-center gap-2">
                        <BookOpen className="text-indigo-650" size={24} />
                        <span>Ficha de Cadastro: {selectedCadastroActor.nome}</span>
                      </h2>
                      <p className="text-xs text-slate-500 font-bold mt-1 uppercase tracking-wider">
                        Qualidade: {
                          selectedCadastroActor.cargo === 'juiz' ? 'Juiz' :
                          selectedCadastroActor.cargo === 'oficial' ? 'Oficial de Justiça' :
                          selectedCadastroActor.cargo === 'assistente' ? 'Assistente de Oficial de Justiça' : 'Instrutor'
                        }
                      </p>
                    </div>

                    <div className="bg-slate-50 border border-slate-150 p-4 rounded-xl text-xs font-bold text-slate-600 space-y-1 w-full sm:w-auto">
                      {selectedCadastroActor.actor.nuit && <p className="font-mono">NUIT: <span className="text-slate-800">{selectedCadastroActor.actor.nuit}</span></p>}
                      {selectedCadastroActor.actor.emails && selectedCadastroActor.actor.emails.length > 0 ? (
                        <p>Emails: <span className="text-slate-800">{(selectedCadastroActor.actor.emails || []).filter(Boolean).join(', ')}</span></p>
                      ) : (
                        selectedCadastroActor.actor.email && <p>Email: <span className="text-slate-800">{selectedCadastroActor.actor.email}</span></p>
                      )}
                      {selectedCadastroActor.actor.telefones && selectedCadastroActor.actor.telefones.length > 0 ? (
                        <p>Telefones: <span className="text-slate-800">{(selectedCadastroActor.actor.telefones || []).filter(Boolean).join(', ')}</span></p>
                      ) : (
                        selectedCadastroActor.actor.telefone && <p>Telefone: <span className="text-slate-800">{selectedCadastroActor.actor.telefone}</span></p>
                      )}
                      {selectedCadastroActor.actor.moradas && selectedCadastroActor.actor.moradas.length > 0 && (
                        <div>
                          <p className="mb-0.5">Moradas:</p>
                          <ul className="list-disc list-inside pl-1 text-[11px] text-slate-700 font-semibold space-y-0.5">
                            {(selectedCadastroActor.actor.moradas || []).map((m: any, idx: number) => (
                              <li key={idx}>
                                {m.endereco} {m.isNotification && <span className="text-indigo-600 font-black text-[10px] uppercase ml-1">(Notificações)</span>}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* List of Processes for this Actor as Arguido */}
                  <div>
                    <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider mb-4">
                      Histórico de Processos ({
                        allProcessos.filter(p => 
                          p.nomeArguido.toLowerCase().trim() === selectedCadastroActor.nome.toLowerCase().trim() && !p.deleted
                        ).length
                      })
                    </h3>

                    {(() => {
                      const actorProcs = allProcessos.filter(p => 
                        p.nomeArguido.toLowerCase().trim() === selectedCadastroActor.nome.toLowerCase().trim() && !p.deleted
                      );

                      if (actorProcs.length === 0) {
                        return (
                          <div className="py-12 text-center text-slate-400 bg-slate-50 rounded-2xl border border-slate-150">
                            <FolderClosed size={36} className="mx-auto text-slate-300 mb-2" />
                            <p className="text-xs font-black text-slate-550">Nenhum processo pendente ou arquivado associado a este ator como arguido.</p>
                          </div>
                        );
                      }

                      return (
                        <div className="overflow-x-auto border border-slate-150 rounded-xl">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-150 text-slate-550 font-black uppercase tracking-wider">
                                <th className="p-3">Nº de Processo</th>
                                <th className="p-3">Data de Entrada</th>
                                <th className="p-3">Última Atualização</th>
                                <th className="p-3">Tipo de Decisão</th>
                                <th className="p-3">Data de Decisão</th>
                                <th className="p-3">Sanções Aplicadas</th>
                                <th className="p-3">Estado</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-150 font-semibold text-slate-700 bg-white">
                              {actorProcs.map((p, idx) => {
                                const hasRevisionDecision = p.revisaoAtiva && p.revisaoCsmjDelibera;

                                const labelMap: { [key: string]: string } = {
                                  advertencia: 'Advertência',
                                  repreensao_registada: 'Repreensão Registada',
                                  multa: 'Multa',
                                  despromocao: 'Despromoção',
                                  transferencia_compulsiva: 'Transferência Compulsiva',
                                  inactividade: 'Inactividade',
                                  aposentacao_compulsiva: 'Aposentação Compulsiva',
                                  demissao: 'Demissão',
                                  expulsao: 'Expulsão',
                                };

                                const decisionType = hasRevisionDecision
                                  ? (p.revisaoCsmjDelibera === 'revogada'
                                      ? 'Revogação da decisão de aplicação de sanções (Arquivado)'
                                      : p.revisaoCsmjDelibera === 'alterada'
                                      ? 'Alteração da decisão de aplicação de sanções'
                                      : 'Manutenção da decisão anterior')
                                  : (p.convocaoDecisao === 'sancoes' ? 'Aplicação de Sanção' :
                                     p.convocaoDecisao === 'arquivamento' ? 'Arquivamento' :
                                     p.arquivado ? 'Arquivamento' : 'Em Tramitação');

                                const hasDecision = hasRevisionDecision || p.convocaoDecisao || p.arquivado;
                                const decisionDate = hasDecision 
                                  ? (p.datasAtos?.convocaoDecisao || p.datasAtos?.arquivado || new Date(p.updatedAt).toLocaleDateString('pt-PT'))
                                  : '-';

                                const activeSancoesList = hasRevisionDecision
                                  ? (p.revisaoCsmjDelibera === 'alterada' 
                                      ? (p.revisaoSancoesAplicadas || []) 
                                      : p.revisaoCsmjDelibera === 'manutencao'
                                      ? (p.sancoesAplicadas || [])
                                      : [])
                                  : (p.sancoesAplicadas || []);

                                const sancoesFormatted = activeSancoesList.map(id => labelMap[id] || id);
                                const sancoesStr = sancoesFormatted.length > 0 ? sancoesFormatted.join(', ') : '-';

                                return (
                                  <tr key={`${p.id || 'actorproc'}-${idx}`} className="hover:bg-slate-50/50">
                                    <td className="p-3 font-mono font-bold">
                                      <button
                                        onClick={() => setViewingProcess(p)}
                                        className="text-indigo-750 hover:text-indigo-900 font-extrabold hover:underline cursor-pointer"
                                        title="Clique para ver a timeline deste processo"
                                      >
                                        {p.numeroProcesso || `N/D (#${p.id})`}
                                      </button>
                                    </td>
                                    <td className="p-3">{p.dataProcesso || '-'}</td>
                                    <td className="p-3 font-mono text-[10px] text-slate-500">{new Date(p.updatedAt).toLocaleDateString('pt-PT')}</td>
                                    <td className="p-3">
                                      <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                                        hasRevisionDecision ? 'bg-indigo-100 text-indigo-850 border border-indigo-200' :
                                        decisionType === 'Aplicação de Sanção' ? 'bg-amber-100 text-amber-850' :
                                        decisionType === 'Arquivamento' ? 'bg-emerald-100 text-emerald-850' :
                                        'bg-blue-100 text-blue-850'
                                      }`}>
                                        {decisionType}
                                      </span>
                                    </td>
                                    <td className="p-3">{decisionDate}</td>
                                    <td className="p-3">
                                      {sancoesFormatted.length > 0 ? (
                                        <div className="flex flex-wrap gap-1">
                                          {sancoesFormatted.map((s, sIdx) => (
                                            <span key={sIdx} className="bg-indigo-50 border border-indigo-150 text-indigo-800 text-[9px] px-1.5 py-0.5 rounded font-bold uppercase">
                                              {s}
                                            </span>
                                          ))}
                                        </div>
                                      ) : (
                                        <span className="text-slate-400 font-medium">{sancoesStr}</span>
                                      )}
                                    </td>
                                    <td className="p-3 uppercase font-black text-[10px]">
                                      {p.arquivado ? (
                                        <span className="text-emerald-700">Arquivado</span>
                                      ) : (
                                        <span className="text-indigo-650">Ativo</span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              ) : (
                /* The standard forms + directory list view */
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                  
                  {/* Form Section */}
                  <div className="lg:col-span-5 bg-slate-50/50 border border-slate-200 p-6 rounded-2xl space-y-5">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                      <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
                        <UserPlus size={16} className="text-indigo-650" />
                        {editingActorId !== null ? 'Editar Registo' : 'Novo Registo'}
                      </h3>
                      {editingActorId !== null && (
                        <button
                          onClick={handleCancelEditActor}
                          className="text-xs font-bold text-slate-500 hover:text-slate-800 transition uppercase cursor-pointer"
                        >
                          Cancelar Edição
                        </button>
                      )}
                    </div>

                    <form onSubmit={handleSaveActor} className="space-y-4">
                      {/* Actor Type Selector */}
                      <div>
                        <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-1.5">
                          Tipo de Ator / Cargo <span className="text-red-500">*</span>
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={editingActorId !== null}
                            onClick={() => setActorType('instrutor')}
                            className={`py-2 px-1 rounded-xl text-[11px] font-black transition cursor-pointer flex items-center justify-center gap-1 border-2 ${
                              actorType === 'instrutor'
                                ? 'bg-indigo-700 text-white border-indigo-700 font-extrabold'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100 disabled:opacity-50'
                            }`}
                          >
                            <UserCheck size={12} />
                            <span>Instrutor</span>
                          </button>

                          <button
                            type="button"
                            disabled={editingActorId !== null}
                            onClick={() => setActorType('juiz')}
                            className={`py-2 px-1 rounded-xl text-[11px] font-black transition cursor-pointer flex items-center justify-center gap-1 border-2 ${
                              actorType === 'juiz'
                                ? 'bg-indigo-700 text-white border-indigo-700 font-extrabold'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100 disabled:opacity-50'
                            }`}
                          >
                            <Scale size={12} />
                            <span>Juiz</span>
                          </button>

                          <button
                            type="button"
                            disabled={editingActorId !== null}
                            onClick={() => setActorType('oficial')}
                            className={`py-2 px-1 rounded-xl text-[11px] font-black transition cursor-pointer flex items-center justify-center gap-1 border-2 ${
                              actorType === 'oficial'
                                ? 'bg-indigo-700 text-white border-indigo-700 font-extrabold'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100 disabled:opacity-50'
                            }`}
                          >
                            <Users size={12} />
                            <span>Oficial Justiça</span>
                          </button>

                          <button
                            type="button"
                            disabled={editingActorId !== null}
                            onClick={() => setActorType('assistente')}
                            className={`py-2 px-1 rounded-xl text-[11px] font-black transition cursor-pointer flex items-center justify-center gap-1 border-2 ${
                              actorType === 'assistente'
                                ? 'bg-indigo-700 text-white border-indigo-700 font-extrabold'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100 disabled:opacity-50'
                            }`}
                          >
                            <Building size={12} />
                            <span>Assist. Oficial</span>
                          </button>
                        </div>
                      </div>

                      {/* Name */}
                      <div>
                        <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-1.5">
                          Nome Completo <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          placeholder="Ex: Dr. Salvador Chamo"
                          value={actorForm.nome}
                          onChange={(e) => setActorForm({ ...actorForm, nome: e.target.value })}
                          className="w-full p-3.5 border-2 border-slate-200 rounded-xl bg-white text-sm font-semibold text-slate-800 focus:outline-none focus:border-indigo-600 transition"
                        />
                      </div>

                      {/* NUIT */}
                      <div>
                        <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-1.5">
                          NUIT (Opcional)
                        </label>
                        <input
                          type="text"
                          placeholder="Ex: 100293444"
                          value={actorForm.nuit}
                          onChange={(e) => setActorForm({ ...actorForm, nuit: e.target.value })}
                          className="w-full p-3.5 border-2 border-slate-200 rounded-xl bg-white text-sm font-mono font-semibold text-slate-800 focus:outline-none focus:border-indigo-600 transition"
                        />
                      </div>

                      {/* Multiple Emails */}
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="block text-xs font-black text-slate-500 uppercase tracking-widest">
                            Emails
                          </label>
                          <button
                            type="button"
                            onClick={() => setActorForm({ ...actorForm, emails: [...actorForm.emails, ''] })}
                            className="text-[10px] font-black text-indigo-700 hover:text-indigo-900 transition flex items-center gap-0.5 cursor-pointer"
                          >
                            <Plus size={10} /> Adicionar
                          </button>
                        </div>
                        <div className="space-y-2">
                          {actorForm.emails.map((email, idx) => (
                            <div key={idx} className="flex gap-2">
                              <input
                                type="email"
                                placeholder="Ex: salvador@csmj.org.mz"
                                value={email}
                                onChange={(e) => {
                                  const newEmails = [...actorForm.emails];
                                  newEmails[idx] = e.target.value;
                                  setActorForm({ ...actorForm, emails: newEmails });
                                }}
                                className="flex-1 p-3 border-2 border-slate-200 rounded-xl bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-600 transition"
                              />
                              {actorForm.emails.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const newEmails = actorForm.emails.filter((_, i) => i !== idx);
                                    setActorForm({ ...actorForm, emails: newEmails });
                                  }}
                                  className="p-2 bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 rounded-xl transition cursor-pointer flex items-center justify-center shrink-0"
                                >
                                  <X size={14} />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Multiple Telefones */}
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="block text-xs font-black text-slate-500 uppercase tracking-widest">
                            Telefones
                          </label>
                          <button
                            type="button"
                            onClick={() => setActorForm({ ...actorForm, telefones: [...actorForm.telefones, ''] })}
                            className="text-[10px] font-black text-indigo-700 hover:text-indigo-900 transition flex items-center gap-0.5 cursor-pointer"
                          >
                            <Plus size={10} /> Adicionar
                          </button>
                        </div>
                        <div className="space-y-2">
                          {actorForm.telefones.map((tel, idx) => (
                            <div key={idx} className="flex gap-2">
                              <input
                                type="text"
                                placeholder="Ex: +258 84 123 4567"
                                value={tel}
                                onChange={(e) => {
                                  const newTels = [...actorForm.telefones];
                                  newTels[idx] = e.target.value;
                                  setActorForm({ ...actorForm, telefones: newTels });
                                }}
                                className="flex-1 p-3 border-2 border-slate-200 rounded-xl bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-600 transition"
                              />
                              {actorForm.telefones.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const newTels = actorForm.telefones.filter((_, i) => i !== idx);
                                    setActorForm({ ...actorForm, telefones: newTels });
                                  }}
                                  className="p-2 bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 rounded-xl transition cursor-pointer flex items-center justify-center shrink-0"
                                >
                                  <X size={14} />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Multiple Moradas with Notification Toggle */}
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="block text-xs font-black text-slate-500 uppercase tracking-widest">
                            Moradas
                          </label>
                          <button
                            type="button"
                            onClick={() => setActorForm({ ...actorForm, moradas: [...actorForm.moradas, { endereco: '', isNotification: false }] })}
                            className="text-[10px] font-black text-indigo-700 hover:text-indigo-900 transition flex items-center gap-0.5 cursor-pointer"
                          >
                            <Plus size={10} /> Adicionar
                          </button>
                        </div>
                        <div className="space-y-3">
                          {actorForm.moradas.map((morada, idx) => (
                            <div key={idx} className="p-3 bg-white border-2 border-slate-200 rounded-xl space-y-2 relative shadow-3xs">
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  placeholder="Ex: Av. Vladimir Lenine, nº 123, Maputo"
                                  value={morada.endereco}
                                  onChange={(e) => {
                                    const newMoradas = [...actorForm.moradas];
                                    newMoradas[idx].endereco = e.target.value;
                                    setActorForm({ ...actorForm, moradas: newMoradas });
                                  }}
                                  className="flex-1 p-2.5 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-600 transition bg-slate-50/30"
                                />
                                {actorForm.moradas.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const newMoradas = actorForm.moradas.filter((_, i) => i !== idx);
                                      setActorForm({ ...actorForm, moradas: newMoradas });
                                    }}
                                    className="p-2 bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-100 rounded-lg transition cursor-pointer flex items-center justify-center shrink-0"
                                  >
                                    <X size={12} />
                                  </button>
                                )}
                              </div>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="radio"
                                  name="notification_address"
                                  checked={morada.isNotification}
                                  onChange={() => {
                                    const newMoradas = actorForm.moradas.map((m, i) => ({
                                      ...m,
                                      isNotification: i === idx
                                    }));
                                    setActorForm({ ...actorForm, moradas: newMoradas });
                                  }}
                                  className="text-indigo-600 focus:ring-indigo-600 h-3.5 w-3.5 cursor-pointer"
                                />
                                <span className="text-[10px] font-bold text-slate-500">Usar para notificações</span>
                              </label>
                            </div>
                          ))}
                        </div>
                      </div>

                      <button
                        type="submit"
                        className="w-full py-4 bg-indigo-700 hover:bg-indigo-800 text-white font-extrabold text-xs uppercase tracking-wider rounded-xl transition shadow-md active:scale-98 cursor-pointer"
                      >
                        {editingActorId !== null ? 'Atualizar Registo' : 'Adicionar Registo'}
                      </button>
                    </form>
                  </div>

                  {/* Lists Section */}
                  <div className="lg:col-span-7 space-y-6">
                    
                    {/* Instructors list */}
                    <div className="border border-slate-150 rounded-2xl p-5 space-y-4 bg-white shadow-3xs">
                      <h4 className="text-xs font-black text-slate-550 uppercase tracking-wider flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <UserCheck size={14} className="text-indigo-650" />
                          Lista de Instrutores ({instrutores.length})
                        </span>
                      </h4>
                      
                      {instrutores.length === 0 ? (
                        <p className="text-xs text-slate-400 py-4 font-semibold">Nenhum instrutor cadastrado na base de dados.</p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[300px] overflow-y-auto pr-1">
                          {instrutores.map((inst) => (
                            <div key={inst.id} className="p-3 bg-white border border-slate-200 hover:border-slate-300 rounded-xl space-y-2 relative group shadow-3xs">
                              <div className="flex items-start justify-between gap-1">
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                                    Instrutor
                                  </span>
                                  <p className="text-xs font-black text-slate-800 mt-1">{inst.nome}</p>
                                </div>
                                <div className="flex gap-1.5">
                                  <button
                                    onClick={() => setSelectedCadastroActor({ nome: inst.nome, cargo: 'instrutor', actor: inst })}
                                    className="p-1 hover:bg-slate-100 text-slate-400 hover:text-indigo-650 rounded-md transition cursor-pointer"
                                    title="Ficha de Cadastro (Processos)"
                                  >
                                    <BookOpen size={11} />
                                  </button>
                                  <button
                                    onClick={() => handleStartEditActor('instrutor', inst)}
                                    className="p-1 hover:bg-slate-100 text-slate-400 hover:text-indigo-650 rounded-md transition cursor-pointer"
                                    title="Editar"
                                  >
                                    <Pencil size={11} />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteActor('instrutor', inst.id!)}
                                    className="p-1 hover:bg-red-50 text-slate-400 hover:text-red-650 rounded-md transition cursor-pointer"
                                    title="Eliminar"
                                  >
                                    <Trash2 size={11} />
                                  </button>
                                </div>
                              </div>

                              <div className="space-y-0.5 text-[10px] text-slate-500 font-bold">
                                {inst.nuit && <p className="font-mono">NUIT: {inst.nuit}</p>}
                                {(inst.emails && inst.emails.length > 0 ? inst.emails : [inst.email]).filter(Boolean).map((e, idx) => (
                                  <p key={idx} className="flex items-center gap-1"><Mail size={9} /> {e}</p>
                                ))}
                                {(inst.telefones && inst.telefones.length > 0 ? inst.telefones : [inst.telefone]).filter(Boolean).map((t, idx) => (
                                  <p key={idx} className="flex items-center gap-1"><Phone size={9} /> {t}</p>
                                ))}
                                {inst.moradas && inst.moradas.length > 0 && (
                                  <div className="pt-1 text-[9px] text-slate-450 border-t border-slate-100 mt-1">
                                    <p className="font-bold uppercase tracking-wider text-[8px] text-slate-400">Moradas:</p>
                                    {inst.moradas.map((m, idx) => (
                                      <p key={idx} className={m.isNotification ? "text-indigo-600 font-black" : ""}>
                                        • {m.endereco} {m.isNotification && " (Notif.)"}
                                      </p>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Judges list */}
                    <div className="border border-slate-150 rounded-2xl p-5 space-y-4 bg-white shadow-3xs">
                      <h4 className="text-xs font-black text-slate-550 uppercase tracking-wider flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Scale size={14} className="text-indigo-650" />
                          Lista de Juízes ({juizes.filter(j => !j.cargo || j.cargo === 'juiz').length})
                        </span>
                      </h4>
                      
                      {juizes.filter(j => !j.cargo || j.cargo === 'juiz').length === 0 ? (
                        <p className="text-xs text-slate-400 py-4 font-semibold">Nenhum juiz cadastrado na base de dados.</p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[300px] overflow-y-auto pr-1">
                          {juizes.filter(j => !j.cargo || j.cargo === 'juiz').map((j) => (
                            <div key={j.id} className="p-3 bg-white border border-slate-200 hover:border-slate-300 rounded-xl space-y-2 relative group shadow-3xs">
                              <div className="flex items-start justify-between gap-1">
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                                    Juiz
                                  </span>
                                  <p className="text-xs font-black text-slate-800 mt-1">{j.nome}</p>
                                </div>
                                <div className="flex gap-1.5">
                                  <button
                                    onClick={() => setSelectedCadastroActor({ nome: j.nome, cargo: 'juiz', actor: j })}
                                    className="p-1 hover:bg-slate-100 text-slate-400 hover:text-indigo-650 rounded-md transition cursor-pointer"
                                    title="Ficha de Cadastro (Processos)"
                                  >
                                    <BookOpen size={11} />
                                  </button>
                                  <button
                                    onClick={() => handleStartEditActor('juiz', j)}
                                    className="p-1 hover:bg-slate-100 text-slate-400 hover:text-indigo-650 rounded-md transition cursor-pointer"
                                    title="Editar"
                                  >
                                    <Pencil size={11} />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteActor('juiz', j.id!)}
                                    className="p-1 hover:bg-red-50 text-slate-400 hover:text-red-650 rounded-md transition cursor-pointer"
                                    title="Eliminar"
                                  >
                                    <Trash2 size={11} />
                                  </button>
                                </div>
                              </div>

                              <div className="space-y-0.5 text-[10px] text-slate-500 font-bold">
                                {j.nuit && <p className="font-mono">NUIT: {j.nuit}</p>}
                                {(j.emails && j.emails.length > 0 ? j.emails : [j.email]).filter(Boolean).map((e, idx) => (
                                  <p key={idx} className="flex items-center gap-1"><Mail size={9} /> {e}</p>
                                ))}
                                {(j.telefones && j.telefones.length > 0 ? j.telefones : [j.telefone]).filter(Boolean).map((t, idx) => (
                                  <p key={idx} className="flex items-center gap-1"><Phone size={9} /> {t}</p>
                                ))}
                                {j.moradas && j.moradas.length > 0 && (
                                  <div className="pt-1 text-[9px] text-slate-450 border-t border-slate-100 mt-1">
                                    <p className="font-bold uppercase tracking-wider text-[8px] text-slate-400">Moradas:</p>
                                    {j.moradas.map((m, idx) => (
                                      <p key={idx} className={m.isNotification ? "text-indigo-600 font-black" : ""}>
                                        • {m.endereco} {m.isNotification && " (Notif.)"}
                                      </p>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Oficiais de Justiça list */}
                    <div className="border border-slate-150 rounded-2xl p-5 space-y-4 bg-white shadow-3xs">
                      <h4 className="text-xs font-black text-slate-550 uppercase tracking-wider flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Users size={14} className="text-indigo-650" />
                          Lista de Oficiais de Justiça ({juizes.filter(j => j.cargo === 'oficial').length})
                        </span>
                      </h4>
                      
                      {juizes.filter(j => j.cargo === 'oficial').length === 0 ? (
                        <p className="text-xs text-slate-400 py-4 font-semibold">Nenhum oficial de justiça cadastrado.</p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[300px] overflow-y-auto pr-1">
                          {juizes.filter(j => j.cargo === 'oficial').map((j) => (
                            <div key={j.id} className="p-3 bg-white border border-slate-200 hover:border-slate-300 rounded-xl space-y-2 relative group shadow-3xs">
                              <div className="flex items-start justify-between gap-1">
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                                    Oficial de Justiça
                                  </span>
                                  <p className="text-xs font-black text-slate-800 mt-1">{j.nome}</p>
                                </div>
                                <div className="flex gap-1.5">
                                  <button
                                    onClick={() => setSelectedCadastroActor({ nome: j.nome, cargo: 'oficial', actor: j })}
                                    className="p-1 hover:bg-slate-100 text-slate-400 hover:text-indigo-650 rounded-md transition cursor-pointer"
                                    title="Ficha de Cadastro (Processos)"
                                  >
                                    <BookOpen size={11} />
                                  </button>
                                  <button
                                    onClick={() => handleStartEditActor('oficial', j)}
                                    className="p-1 hover:bg-slate-100 text-slate-400 hover:text-indigo-650 rounded-md transition cursor-pointer"
                                    title="Editar"
                                  >
                                    <Pencil size={11} />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteActor('oficial', j.id!)}
                                    className="p-1 hover:bg-red-50 text-slate-400 hover:text-red-650 rounded-md transition cursor-pointer"
                                    title="Eliminar"
                                  >
                                    <Trash2 size={11} />
                                  </button>
                                </div>
                              </div>

                              <div className="space-y-0.5 text-[10px] text-slate-500 font-bold">
                                {j.nuit && <p className="font-mono">NUIT: {j.nuit}</p>}
                                {(j.emails && j.emails.length > 0 ? j.emails : [j.email]).filter(Boolean).map((e, idx) => (
                                  <p key={idx} className="flex items-center gap-1"><Mail size={9} /> {e}</p>
                                ))}
                                {(j.telefones && j.telefones.length > 0 ? j.telefones : [j.telefone]).filter(Boolean).map((t, idx) => (
                                  <p key={idx} className="flex items-center gap-1"><Phone size={9} /> {t}</p>
                                ))}
                                {j.moradas && j.moradas.length > 0 && (
                                  <div className="pt-1 text-[9px] text-slate-450 border-t border-slate-100 mt-1">
                                    <p className="font-bold uppercase tracking-wider text-[8px] text-slate-400">Moradas:</p>
                                    {j.moradas.map((m, idx) => (
                                      <p key={idx} className={m.isNotification ? "text-indigo-600 font-black" : ""}>
                                        • {m.endereco} {m.isNotification && " (Notif.)"}
                                      </p>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Assistentes de Oficiais de Justiça list */}
                    <div className="border border-slate-150 rounded-2xl p-5 space-y-4 bg-white shadow-3xs">
                      <h4 className="text-xs font-black text-slate-550 uppercase tracking-wider flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Building size={14} className="text-indigo-650" />
                          Lista de Assistentes de Oficiais de Justiça ({juizes.filter(j => j.cargo === 'assistente').length})
                        </span>
                      </h4>
                      
                      {juizes.filter(j => j.cargo === 'assistente').length === 0 ? (
                        <p className="text-xs text-slate-400 py-4 font-semibold">Nenhum assistente cadastrado.</p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[300px] overflow-y-auto pr-1">
                          {juizes.filter(j => j.cargo === 'assistente').map((j) => (
                            <div key={j.id} className="p-3 bg-white border border-slate-200 hover:border-slate-300 rounded-xl space-y-2 relative group shadow-3xs">
                              <div className="flex items-start justify-between gap-1">
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded">
                                    Assistente de Oficial
                                  </span>
                                  <p className="text-xs font-black text-slate-800 mt-1">{j.nome}</p>
                                </div>
                                <div className="flex gap-1.5">
                                  <button
                                    onClick={() => setSelectedCadastroActor({ nome: j.nome, cargo: 'assistente', actor: j })}
                                    className="p-1 hover:bg-slate-100 text-slate-400 hover:text-indigo-650 rounded-md transition cursor-pointer"
                                    title="Ficha de Cadastro (Processos)"
                                  >
                                    <BookOpen size={11} />
                                  </button>
                                  <button
                                    onClick={() => handleStartEditActor('assistente', j)}
                                    className="p-1 hover:bg-slate-100 text-slate-400 hover:text-indigo-650 rounded-md transition cursor-pointer"
                                    title="Editar"
                                  >
                                    <Pencil size={11} />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteActor('assistente', j.id!)}
                                    className="p-1 hover:bg-red-50 text-slate-400 hover:text-red-650 rounded-md transition cursor-pointer"
                                    title="Eliminar"
                                  >
                                    <Trash2 size={11} />
                                  </button>
                                </div>
                              </div>

                              <div className="space-y-0.5 text-[10px] text-slate-500 font-bold">
                                {j.nuit && <p className="font-mono">NUIT: {j.nuit}</p>}
                                {(j.emails && j.emails.length > 0 ? j.emails : [j.email]).filter(Boolean).map((e, idx) => (
                                  <p key={idx} className="flex items-center gap-1"><Mail size={9} /> {e}</p>
                                ))}
                                {(j.telefones && j.telefones.length > 0 ? j.telefones : [j.telefone]).filter(Boolean).map((t, idx) => (
                                  <p key={idx} className="flex items-center gap-1"><Phone size={9} /> {t}</p>
                                ))}
                                {j.moradas && j.moradas.length > 0 && (
                                  <div className="pt-1 text-[9px] text-slate-450 border-t border-slate-100 mt-1">
                                    <p className="font-bold uppercase tracking-wider text-[8px] text-slate-400">Moradas:</p>
                                    {j.moradas.map((m, idx) => (
                                      <p key={idx} className={m.isNotification ? "text-indigo-600 font-black" : ""}>
                                        • {m.endereco} {m.isNotification && " (Notif.)"}
                                      </p>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                  </div>
                </div>
              )}
            </div>
          )}

          {/* Tab 4: Recycle Bin & Archive (Lixeira / Arquivo de Segurança) */}
          {selectedTab === 'lixeira' && (
            <div className="p-6 space-y-6">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-slate-200 pb-4 gap-4">
                <div>
                  <h2 className="text-lg font-black text-rose-800 tracking-tight flex items-center gap-2">
                    <Trash2 className="text-rose-600" size={22} />
                    <span>Arquivo de Segurança e Lixeira</span>
                  </h2>
                  <p className="text-xs text-slate-500 font-bold mt-1">
                    Recupere itens excluídos ou remova-os permanentemente da sua base de dados do CSMJ de forma segura.
                  </p>
                </div>

                {/* Subtabs to switch between processes and documents */}
                <div className="flex bg-slate-100 p-1 rounded-xl self-stretch md:self-auto">
                  <button
                    onClick={() => setTrashSubTab('processos')}
                    className={`flex-1 md:flex-none px-4 py-2 text-xs font-black rounded-lg transition duration-150 cursor-pointer flex items-center justify-center gap-1.5 ${
                      trashSubTab === 'processos'
                        ? 'bg-white text-slate-800 shadow-sm'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <span>Processos Movidos</span>
                    <span className={`px-2 py-0.5 text-[10px] rounded-full font-extrabold ${
                      trashSubTab === 'processos' ? 'bg-rose-100 text-rose-800' : 'bg-slate-200 text-slate-600'
                    }`}>
                      {deletedProcessesCount}
                    </span>
                  </button>

                  <button
                    onClick={() => setTrashSubTab('documentos')}
                    className={`flex-1 md:flex-none px-4 py-2 text-xs font-black rounded-lg transition duration-150 cursor-pointer flex items-center justify-center gap-1.5 ${
                      trashSubTab === 'documentos'
                        ? 'bg-white text-slate-800 shadow-sm'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <span>Documentos Eliminados</span>
                    <span className={`px-2 py-0.5 text-[10px] rounded-full font-extrabold ${
                      trashSubTab === 'documentos' ? 'bg-rose-100 text-rose-800' : 'bg-slate-200 text-slate-600'
                    }`}>
                      {deletedFilesCount}
                    </span>
                  </button>
                </div>
              </div>

              {/* Subtab Content: Deleted Processes */}
              {trashSubTab === 'processos' && (
                <div className="space-y-4">
                  {deletedProcessos.length === 0 ? (
                    <div className="py-16 text-center text-slate-400 bg-slate-50/50 rounded-2xl border-2 border-dashed border-slate-200">
                      <Trash2 size={48} className="mx-auto text-rose-200 mb-3" />
                      <p className="text-sm font-black text-slate-600">Nenhum processo no Arquivo de Segurança</p>
                      <p className="text-[11px] text-slate-400 mt-1 max-w-xs mx-auto">
                        Quando apaga um processo no painel de controlo geral, ele é movido temporariamente para este arquivo antes de ser limpo.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto bg-white border border-slate-200 rounded-2xl shadow-3xs">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50/70 border-b border-slate-200">
                            <th className="p-4 text-xs font-black text-slate-550 uppercase tracking-wider">Processo ID / Nº</th>
                            <th className="p-4 text-xs font-black text-slate-550 uppercase tracking-wider">Arguido / Acusado</th>
                            <th className="p-4 text-xs font-black text-slate-550 uppercase tracking-wider">Nuit</th>
                            <th className="p-4 text-xs font-black text-slate-550 uppercase tracking-wider">Eliminado Em</th>
                            <th className="p-4 text-xs font-black text-slate-550 uppercase tracking-wider text-right">Ações</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {deletedProcessos.map((p, idx) => (
                            <tr key={`${p.id || 'deleted'}-${idx}`} className="hover:bg-rose-50/10 transition">
                              <td className="p-4">
                                <span className="font-mono text-xs font-black text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                                  {p.numeroProcesso || `ID# ${p.id}`}
                                </span>
                              </td>
                              <td className="p-4">
                                <p className="text-xs font-black text-slate-800">{p.nomeArguido}</p>
                                <p className="text-[10px] text-slate-400 font-bold mt-0.5">{p.tribunal}</p>
                              </td>
                              <td className="p-4 font-mono text-xs text-slate-500 font-bold">
                                {p.nuitArguido}
                              </td>
                              <td className="p-4 text-xs text-slate-450 font-bold">
                                {p.deletedAt ? new Date(p.deletedAt).toLocaleString('pt-MZ') : 'Desconhecido'}
                              </td>
                              <td className="p-4 text-right">
                                <div className="flex justify-end gap-2">
                                  <button
                                    onClick={() => handleRestoreProcess(p.id!)}
                                    className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-150 text-indigo-700 font-black text-xs rounded-lg transition duration-150 cursor-pointer flex items-center gap-1"
                                    title="Restaurar processo para o painel ativo"
                                  >
                                    <RefreshCw size={12} />
                                    <span>Recuperar</span>
                                  </button>
                                  <button
                                    onClick={() => handlePermanentDeleteProcess(p.id!)}
                                    className="px-3 py-1.5 bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-700 font-black text-xs rounded-lg transition duration-150 cursor-pointer flex items-center gap-1 border border-rose-100 hover:border-rose-650"
                                    title="Excluir de vez da base de dados"
                                  >
                                    <Trash2 size={12} />
                                    <span>Eliminar</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Subtab Content: Deleted Documents */}
              {trashSubTab === 'documentos' && (
                <div className="space-y-4">
                  {allDeletedFiles.length === 0 ? (
                    <div className="py-16 text-center text-slate-400 bg-slate-50/50 rounded-2xl border-2 border-dashed border-slate-200">
                      <FileText size={48} className="mx-auto text-rose-200 mb-3" />
                      <p className="text-sm font-black text-slate-600">Nenhum documento na Lixeira</p>
                      <p className="text-[11px] text-slate-400 mt-1 max-w-xs mx-auto">
                        Documentos ou pareceres eliminados durante a instrução do processo serão salvos temporariamente nesta listagem.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto bg-white border border-slate-200 rounded-2xl shadow-3xs">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50/70 border-b border-slate-200">
                            <th className="p-4 text-xs font-black text-slate-500 uppercase tracking-wider">Ficheiro / Documento</th>
                            <th className="p-4 text-xs font-black text-slate-500 uppercase tracking-wider">Tamanho</th>
                            <th className="p-4 text-xs font-black text-slate-500 uppercase tracking-wider">Processo de Origem</th>
                            <th className="p-4 text-xs font-black text-slate-500 uppercase tracking-wider">Secção / Fase</th>
                            <th className="p-4 text-xs font-black text-slate-500 uppercase tracking-wider">Eliminado Em</th>
                            <th className="p-4 text-xs font-black text-slate-500 uppercase tracking-wider text-right">Ações</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {allDeletedFiles.map((item, idx) => (
                            <tr key={`${item.processId}-${item.anexoId || item.name}-${item.deletedAt || idx}-${idx}`} className="hover:bg-rose-50/10 transition">
                              <td className="p-4">
                                <div className="flex items-center gap-2.5">
                                  <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center font-bold text-xs">
                                    PDF
                                  </div>
                                  <div>
                                    <p className="text-xs font-black text-slate-850 line-clamp-1 max-w-[200px]" title={item.name}>
                                      {item.name}
                                    </p>
                                    {item.notes && (
                                      <p className="text-[10px] text-slate-400 font-bold mt-0.5 line-clamp-1 max-w-[200px]" title={item.notes}>
                                        Obs: {item.notes}
                                      </p>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="p-4 font-mono text-xs text-slate-500 font-semibold">
                                {Math.round(item.size / 1024)} KB
                              </td>
                              <td className="p-4">
                                <p className="text-xs font-black text-slate-800 line-clamp-1 max-w-[150px]">{item.processNomeArguido}</p>
                                <p className="text-[10px] text-slate-400 font-mono font-bold mt-0.5">{item.processNumero}</p>
                              </td>
                              <td className="p-4">
                                <span className="bg-slate-100 text-slate-650 px-2 py-0.5 rounded text-[10px] font-black uppercase">
                                  {item.key}
                                </span>
                              </td>
                              <td className="p-4 text-xs text-slate-450 font-bold">
                                {item.deletedAt ? new Date(item.deletedAt).toLocaleString('pt-MZ') : 'Desconhecido'}
                              </td>
                              <td className="p-4 text-right">
                                <div className="flex justify-end gap-2 items-center">
                                  {item.dataUrl && (
                                    <a
                                      href={item.dataUrl}
                                      download={item.name}
                                      className="p-1 px-2 bg-slate-50 hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition duration-150 rounded-lg cursor-pointer flex items-center gap-1 text-[11px] font-bold border border-slate-200"
                                      title="Descarregar PDF para verificação"
                                    >
                                      <Download size={11} />
                                      <span>Descarregar</span>
                                    </a>
                                  )}
                                  <button
                                    onClick={() => handleRestoreDocument(item.processId, item.anexoId)}
                                    className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-150 text-indigo-700 font-black text-xs rounded-lg transition duration-150 cursor-pointer flex items-center gap-1"
                                    title="Restaurar documento para a respetiva fase"
                                  >
                                    <RefreshCw size={12} />
                                    <span>Recuperar</span>
                                  </button>
                                  <button
                                    onClick={() => handlePermanentDeleteDocument(item.processId, item.anexoId)}
                                    className="px-3 py-1.5 bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-700 font-black text-xs rounded-lg transition duration-150 cursor-pointer flex items-center gap-1 border border-rose-100"
                                    title="Remover definitivamente"
                                  >
                                    <Trash2 size={12} />
                                    <span>Apagar</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
