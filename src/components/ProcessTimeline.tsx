import React, { useState, useEffect } from 'react';
import { db, Processo, AnexoMeta } from '../db';
import NotesModal from './NotesModal';
import { 
  CheckCircle2, 
  Clock, 
  FileText, 
  Download, 
  ArrowLeft, 
  User, 
  Hash, 
  Building, 
  AlertCircle, 
  Calendar,
  Play,
  RotateCcw,
  Plus,
  Trash2,
  Eye,
  X,
  ExternalLink,
  MessageSquare,
  Save,
  Scale
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { jsPDF } from 'jspdf';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';

const loadImage = (url: string): Promise<{ width: number; height: number }> => {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth || 200, height: img.naturalHeight || 200 });
    };
    img.onerror = () => {
      resolve({ width: 200, height: 200 });
    };
    img.src = url;
  });
};

interface ProcessTimelineProps {
  processo: Processo;
  onBack: () => void;
  onResume: (id: number, targetStep?: number, targetSubStep?: number) => void;
  onUpdateProcess?: (updated: Processo) => void;
}

export default function ProcessTimeline({ processo, onBack, onResume, onUpdateProcess }: ProcessTimelineProps) {
  const [selectedFile, setSelectedFile] = useState<AnexoMeta | null>(null);
  const [docNotes, setDocNotes] = useState('');
  const [notesModalData, setNotesModalData] = useState<{
    nodeKey?: string;
    nodeTitle?: string;
  } | null>(null);
  const [allActors, setAllActors] = useState<{ id?: number; nome: string; type: 'instrutor' | 'juiz' }[]>([]);
  const [showDetailedSummary, setShowDetailedSummary] = useState(true);

  useEffect(() => {
    const loadActors = async () => {
      try {
        const insts = await db.instrutores.toArray();
        const juizs = await db.juizes.toArray();
        setAllActors([
          ...insts.map(i => ({ ...i, type: 'instrutor' as const })),
          ...juizs.map(j => ({ ...j, type: 'juiz' as const }))
        ]);
      } catch (err) {
        console.error('Error loading actors in timeline:', err);
      }
    };
    loadActors();
  }, []);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
    confirmText?: string;
    cancelText?: string;
    isDestructive?: boolean;
  } | null>(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);

  // Helper to determine initial open/close states
  const getInitialExpansionStates = () => {
    if (!processo) {
      return { factos: false, instrucao: false, decisao: false, revisao: false };
    }

    const isRevisaoAtiva = !!processo.revisaoAtiva;
    const isProcessFindoVal = (() => {
      if (isRevisaoAtiva) {
        return (!!processo.revisaoCsmjDelibera && !!processo.revisaoComunicacaoArguido) || !!processo.revisaoArquivada;
      }
      return !!processo.comunicacaoArguido || !!processo.arquivado;
    })();

    if (isProcessFindoVal) {
      return { factos: false, instrucao: false, decisao: false, revisao: false };
    } else {
      if (isRevisaoAtiva) {
        return { factos: false, instrucao: false, decisao: false, revisao: true };
      } else if (
        processo.conclusaoIndicios ||
        processo.faseSeguinteEnvioPres ||
        processo.faseSeguinteConvocacao ||
        processo.convocaoDecisao ||
        processo.comunicacaoArguido ||
        processo.arquivado
      ) {
        return { factos: false, instrucao: false, decisao: true, revisao: false };
      } else if (processo.iniciarInstrucao) {
        return { factos: false, instrucao: true, decisao: false, revisao: false };
      } else {
        return { factos: true, instrucao: false, decisao: false, revisao: false };
      }
    }
  };

  const initialStates = getInitialExpansionStates();

  const [expandFactos, setExpandFactos] = useState<boolean>(initialStates.factos);
  const [expandInstrucao, setExpandInstrucao] = useState<boolean>(initialStates.instrucao);
  const [expandDecisao, setExpandDecisao] = useState<boolean>(initialStates.decisao);
  const [expandRevisao, setExpandRevisao] = useState<boolean>(initialStates.revisao);

  useEffect(() => {
    const freshStates = getInitialExpansionStates();
    setExpandFactos(freshStates.factos);
    setExpandInstrucao(freshStates.instrucao);
    setExpandDecisao(freshStates.decisao);
    setExpandRevisao(freshStates.revisao);
  }, [processo?.id]);

  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [selectedPhaseTab, setSelectedPhaseTab] = useState<'all' | 1 | 2 | 3 | 4 | 5 | 6>('all');

  useEffect(() => {
    if (selectedPhaseTab === 1) {
      setExpandFactos(true);
    } else if ([2, 3, 4].includes(selectedPhaseTab as number)) {
      setExpandInstrucao(true);
    } else if (selectedPhaseTab === 5) {
      setExpandDecisao(true);
    } else if (selectedPhaseTab === 6) {
      setExpandRevisao(true);
    }
  }, [selectedPhaseTab]);

  const toggleKey = (key: string) => {
    setExpandedKeys(prev => ({
      ...prev,
      [key]: prev[key] === true ? false : true
    }));
  };

  const isExpanded = (key: string) => {
    return expandedKeys[key] === true; // default to false (collapsed)
  };

  const handleCollapseAll = () => {
    setExpandedKeys({});
  };

  const handleExpandAll = () => {
    const expanded: Record<string, boolean> = {};
    nodes.forEach(node => {
      if (node.subParts && node.subParts.length > 0) {
        expanded[node.key] = true;
        const markSub = (parts: SubPartItem[]) => {
          parts.forEach(p => {
            if (p.subParts && p.subParts.length > 0) {
              expanded[p.key || p.title] = true;
              markSub(p.subParts);
            }
          });
        };
        markSub(node.subParts);
      }
    });
    setExpandedKeys(expanded);
  };

  const handleExportPDF = async () => {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4'
    });

    let y = 20;
    const margin = 20;
    const pageWidth = doc.internal.pageSize.getWidth();
    const contentWidth = pageWidth - (margin * 2);

    const getActDate = (key: string, isCompleted?: boolean): string => {
      if (!key) {
        return isCompleted ? (processo.dataProcesso ? new Date(processo.dataProcesso).toLocaleDateString('pt-PT') : new Date(processo.updatedAt).toLocaleDateString('pt-PT')) : 'Pendente';
      }
      if (processo.datasAtos?.[key]) {
        return new Date(processo.datasAtos[key]).toLocaleDateString('pt-PT');
      }
      if (key === 'step1') {
        return processo.dataProcesso ? new Date(processo.dataProcesso).toLocaleDateString('pt-PT') : 'N/D';
      }

      // Composite phase key resolution
      const compositeMap: { [key: string]: string[] } = {
        'mediocre_fase1': ['m1', 'm2', 'm3', 'm4'],
        'mediocre_fase2': ['m5', 'm6', 'm7'],
        'mediocre_fase3': ['m8', 'm9', 'm10', 'm11'],
        'pre_instrucao': ['i1', 'i2', 'i3'],
        'pre_instrucao_csmj': ['c3', 'i1', 'i2', 'i3'],
        'pre_instrucao_participacao': ['p6', 'i1', 'i2', 'i3'],
        'preliminares_inspecao': ['i_reg', 'i_dist', 'i_prop', 'i_conv'],
        'preliminares_csmj': ['c1', 'c2'],
        'preliminares_participacao': ['p1', 'p2', 'p3', 'p4', 'p5'],
        'diligencias_fase': ['dil_instrutor', 'dil_arguido', 'dil_aceites', 'dil_nao_aceites', 'recursoDecisaoInstrutor', 'diligenciasDeterminadasRecurso'],
        'conclusao_instrucao_fase': ['acusao_elaboracao', 'acusao_enviada', 'acusao_conser', 'acusao_defesa_doc', 'acusao_relatorio_final_doc', 'acusao_apresentacao_dl_doc', 'conclusaoIndicios', 'relatorio_final', 'apres_dep_legal', 'dl_remessa_plenario_doc', 'dl_decide_devolucao_doc', 'dl_devolucao_instrutor_doc', 'dl_sana_inconsistencia_doc'],
        'fase_decisao_csmj': ['fase_parecer', 'fase_envio_pres', 'fase_convocacao', 'convocaoDecisao', 'fase_comunicacao_arguido_doc'],
        'revisao_decisoes_disciplinares': ['revisao_csmj_delibera', 'revisao_comunicacao_arguido', 'revisao_arquivada']
      };

      if (compositeMap[key]) {
        const childDates = compositeMap[key]
          .map(ck => processo.datasAtos?.[ck])
          .filter(Boolean)
          .map(d => new Date(d!));
        if (childDates.length > 0) {
          const maxDate = new Date(Math.max(...childDates.map(d => d.getTime())));
          return maxDate.toLocaleDateString('pt-PT');
        }
      }

      if (isCompleted) {
        return processo.dataProcesso ? new Date(processo.dataProcesso).toLocaleDateString('pt-PT') : new Date(processo.updatedAt).toLocaleDateString('pt-PT');
      }

      return 'Pendente';
    };

    // Helper to add text and update y with wrapping
    const addText = (
      text: string, 
      fontSize: number, 
      isBold: boolean, 
      color: [number, number, number], 
      spacingBefore = 2, 
      spacingAfter = 3, 
      indent = 0
    ) => {
      doc.setFontSize(fontSize);
      doc.setFont('helvetica', isBold ? 'bold' : 'normal');
      doc.setTextColor(color[0], color[1], color[2]);
      
      if (y > 270) {
        doc.addPage();
        y = 20;
      }

      y += spacingBefore;
      
      const lines = doc.splitTextToSize(text, contentWidth - indent);
      lines.forEach((line: string) => {
        if (y > 270) {
          doc.addPage();
          y = 20;
        }
        doc.text(line, margin + indent, y);
        y += (fontSize * 0.35) + 1.2; // proportional spacing
      });

      y += spacingAfter;
    };

    // 1. Draw header ornament
    doc.setFillColor(79, 70, 229); // indigo-600
    doc.rect(margin, y, contentWidth, 2, 'F');
    y += 6;

    // Official Stamp "CARIMBO DE TRAMITAÇÃO"
    const badge = getStatusBadge();
    doc.setDrawColor(220, 38, 38); // red
    doc.setLineWidth(1.2);
    doc.setFillColor(254, 242, 242); // very light red tint background
    doc.roundedRect(pageWidth - margin - 55, y, 55, 23, 1, 1, 'FD');
    
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(220, 38, 38);
    doc.text("CSMJ — INSPECÇÃO DE JUDICIAL", pageWidth - margin - 52, y + 5);
    
    doc.setFontSize(8.5);
    doc.text(`FASE REGULAMENTAR:`, pageWidth - margin - 52, y + 11);
    doc.text(`${badge.text.toUpperCase()}`, pageWidth - margin - 52, y + 15);
    
    const finalStampDate = processo.datasAtos?.['convocaoDecisao'] || processo.datasAtos?.['arquivado'] || new Date(processo.updatedAt).toLocaleDateString('pt-PT');
    doc.setFontSize(8);
    doc.text(`DATA: ${finalStampDate}`, pageWidth - margin - 52, y + 20);

    // Title
    addText("ESQUEMA DA TIMELINE DISCIPLINAR", 18, true, [15, 23, 42], 0, 4);

    // Separator
    doc.setDrawColor(226, 232, 240); // border-slate-200
    doc.setLineWidth(0.5);
    doc.line(margin, y + 25, margin + contentWidth, y + 25);
    y += 28;

    // Process metadata
    addText(`Processo Nº: ${processo.numeroProcesso || 'N/D'}  |  Data do Processo: ${processo.dataProcesso ? new Date(processo.dataProcesso).toLocaleDateString('pt-PT') : 'N/D'}`, 10, true, [100, 116, 139], 0, 1.5);
    addText(`Arguido: ${processo.nomeArguido || 'N/D'} (${processo.tribunal || 'N/D'})`, 10, false, [71, 85, 105], 0, 1.5);
    addText(`Fase Atual: ${badge.text.toUpperCase()}`, 10, false, [71, 85, 105], 0, 1.5);
    addText(`Esquema exportado em: ${new Date().toLocaleString('pt-PT')}`, 9, false, [148, 163, 184], 0, 4);

    doc.line(margin, y, margin + contentWidth, y);
    y += 8;

    // CHAPTER I
    addText("Capítulo I: Conhecimento dos Factos", 14, true, [79, 70, 229], 0, 4);
    
    factosNodes.forEach((node) => {
      const statusText = node.completed ? "[CONCLUÍDO]" : node.active ? "[EM CURSO]" : "[PENDENTE]";
      const statusColor: [number, number, number] = node.completed ? [16, 124, 65] : node.active ? [79, 70, 229] : [100, 116, 139];
      const actDate = getActDate(node.key, node.completed);
      
      addText(`• ${node.title} — ${statusText} [Praticado em: ${actDate}]`, 11, true, statusColor, 2, 0.5);
      if (node.description) {
        addText(node.description, 9.5, false, [71, 85, 105], 0, 1.5, 6);
      }

      if (node.subParts) {
        node.subParts.forEach((sp) => {
          const spStatus = sp.completed ? "[CONCLUÍDO]" : sp.active ? "[EM CURSO]" : "[PENDENTE]";
          const spColor: [number, number, number] = sp.completed ? [16, 124, 65] : sp.active ? [79, 70, 229] : [100, 116, 139];
          const spDate = getActDate(sp.key || '', sp.completed);
          
          addText(`  - ${sp.title} — ${spStatus} [Praticado em: ${spDate}]`, 10, true, spColor, 1, 0.5, 6);
          if (sp.description) {
            addText(sp.description, 9, false, [100, 116, 139], 0, 1, 12);
          }
          
          if (sp.subParts) {
            sp.subParts.forEach((nested) => {
              const nestStatus = nested.completed ? "[CONCLUÍDO]" : nested.active ? "[EM CURSO]" : "[PENDENTE]";
              const nestColor: [number, number, number] = nested.completed ? [16, 124, 65] : nested.active ? [79, 70, 229] : [100, 116, 139];
              const nestDate = getActDate(nested.key || '', nested.completed);
              
              addText(`    * ${nested.title} — ${nestStatus} [Praticado em: ${nestDate}]`, 9, false, nestColor, 0.5, 0.5, 12);
              if (nested.description) {
                addText(nested.description, 8.5, false, [120, 130, 145], 0, 0.5, 18);
              }
            });
          }
        });
      }
      y += 2;
    });

    y += 4;
    
    // CHAPTER II
    addText("Capítulo II: Fase da Instrução", 14, true, [79, 70, 229], 4, 4);

    if (instrucaoNodes.length === 0) {
      addText("A fase de instrução ainda não foi aberta para este processo disciplinar.", 10, false, [148, 163, 184], 0, 4, 6);
    } else {
      instrucaoNodes.forEach((node) => {
        const statusText = node.completed ? "[CONCLUÍDO]" : node.active ? "[EM CURSO]" : "[PENDENTE]";
        const statusColor: [number, number, number] = node.completed ? [16, 124, 65] : node.active ? [79, 70, 229] : [100, 116, 139];
        const actDate = getActDate(node.key, node.completed);
        
        addText(`• ${node.title} — ${statusText} [Praticado em: ${actDate}]`, 11, true, statusColor, 2, 0.5);
        if (node.description) {
          addText(node.description, 9.5, false, [71, 85, 105], 0, 1.5, 6);
        }

        if (node.subParts) {
          node.subParts.forEach((sp) => {
            const spStatus = sp.completed ? "[CONCLUÍDO]" : sp.active ? "[EM CURSO]" : "[PENDENTE]";
            const spColor: [number, number, number] = sp.completed ? [16, 124, 65] : sp.active ? [79, 70, 229] : [100, 116, 139];
            const spDate = getActDate(sp.key || '', sp.completed);
            
            addText(`  - ${sp.title} — ${spStatus} [Praticado em: ${spDate}]`, 10, true, spColor, 1, 0.5, 6);
            if (sp.description) {
              addText(sp.description, 9, false, [100, 116, 139], 0, 1, 12);
            }
            
            if (sp.subParts) {
              sp.subParts.forEach((nested) => {
                const nestStatus = nested.completed ? "[CONCLUÍDO]" : nested.active ? "[EM CURSO]" : "[PENDENTE]";
                const nestColor: [number, number, number] = nested.completed ? [16, 124, 65] : nested.active ? [79, 70, 229] : [100, 116, 139];
                const nestDate = getActDate(nested.key || '', nested.completed);
                
                addText(`    * ${nested.title} — ${nestStatus} [Praticado em: ${nestDate}]`, 9, false, nestColor, 0.5, 0.5, 12);
                if (nested.description) {
                  addText(nested.description, 8.5, false, [120, 130, 145], 0, 0.5, 18);
                }
              });
            }
          });
        }
        y += 2;
      });
    }

    // CHAPTER III: Fase da Decisão
    y += 4;
    addText("Capítulo III: Fase da Decisão", 14, true, [79, 70, 229], 4, 4);

    if (decisaoNodes.length === 0) {
      addText("A fase de decisão ainda não foi aberta para este processo disciplinar.", 10, false, [148, 163, 184], 0, 4, 6);
    } else {
      decisaoNodes.forEach((node) => {
        const statusText = node.completed ? "[CONCLUÍDO]" : node.active ? "[EM CURSO]" : "[PENDENTE]";
        const statusColor: [number, number, number] = node.completed ? [16, 124, 65] : node.active ? [79, 70, 229] : [100, 116, 139];
        const actDate = getActDate(node.key, node.completed);
        
        addText(`• ${node.title} — ${statusText} [Praticado em: ${actDate}]`, 11, true, statusColor, 2, 0.5);
        if (node.description) {
          addText(node.description, 9.5, false, [71, 85, 105], 0, 1.5, 6);
        }

        if (node.subParts) {
          node.subParts.forEach((sp) => {
            const spStatus = sp.completed ? "[CONCLUÍDO]" : sp.active ? "[EM CURSO]" : "[PENDENTE]";
            const spColor: [number, number, number] = sp.completed ? [16, 124, 65] : sp.active ? [79, 70, 229] : [100, 116, 139];
            const spDate = getActDate(sp.key || '', sp.completed);
            
            addText(`  - ${sp.title} — ${spStatus} [Praticado em: ${spDate}]`, 10, true, spColor, 1, 0.5, 6);
            if (sp.description) {
              addText(sp.description, 9, false, [100, 116, 139], 0, 1, 12);
            }
            
            if (sp.subParts) {
              sp.subParts.forEach((nested) => {
                const nestStatus = nested.completed ? "[CONCLUÍDO]" : nested.active ? "[EM CURSO]" : "[PENDENTE]";
                const nestColor: [number, number, number] = nested.completed ? [16, 124, 65] : nested.active ? [79, 70, 229] : [100, 116, 139];
                const nestDate = getActDate(nested.key || '', nested.completed);
                
                addText(`    * ${nested.title} — ${nestStatus} [Praticado em: ${nestDate}]`, 9, false, nestColor, 0.5, 0.5, 12);
                if (nested.description) {
                  addText(nested.description, 8.5, false, [120, 130, 145], 0, 0.5, 18);
                }
              });
            }
          });
        }
        y += 2;
      });
    }

    // CHAPTER IV: Revisão
    if (processo.revisaoAtiva) {
      y += 4;
      addText("Capítulo IV: Revisão", 14, true, [79, 70, 229], 4, 4);

      if (revisaoNodes.length === 0) {
        addText("A fase de revisão ainda não foi iniciada.", 10, false, [148, 163, 184], 0, 4, 6);
      } else {
        revisaoNodes.forEach((node) => {
          const statusText = node.key === 'revisao_decisoes_disciplinares' && processo.revisaoArquivada
            ? "[ARQUIVADO]"
            : node.completed 
            ? "[CONCLUÍDO]" 
            : node.active 
            ? "[EM CURSO]" 
            : "[PENDENTE]";
          const statusColor: [number, number, number] = node.key === 'revisao_decisoes_disciplinares' && processo.revisaoArquivada
            ? [220, 38, 38]
            : node.completed 
            ? [16, 124, 65] 
            : node.active 
            ? [79, 70, 229] 
            : [100, 116, 139];
          const actDate = getActDate(node.key, node.completed);
          
          addText(`• ${node.title} — ${statusText} [Praticado em: ${actDate}]`, 11, true, statusColor, 2, 0.5);
          if (node.description) {
            addText(node.description, 9.5, false, [71, 85, 105], 0, 1.5, 6);
          }

          if (node.subParts) {
            node.subParts.forEach((sp) => {
              const spStatus = sp.completed ? "[CONCLUÍDO]" : sp.active ? "[EM CURSO]" : "[PENDENTE]";
              const spColor: [number, number, number] = sp.completed ? [16, 124, 65] : sp.active ? [79, 70, 229] : [100, 116, 139];
              const spDate = getActDate(sp.key || '', sp.completed);
              
              addText(`  - ${sp.title} — ${spStatus} [Praticado em: ${spDate}]`, 10, true, spColor, 1, 0.5, 6);
              if (sp.description) {
                addText(sp.description, 9, false, [100, 116, 139], 0, 1, 12);
              }
            });
          }
          y += 2;
        });
      }
    }

    // ==========================================================
    // SEÇÃO DE DOCUMENTOS INTEGRADOS (POR ORDEM DOS ATOS) - TIMELINE
    // ==========================================================
    const gatheredAttachments: Array<{
      file: AnexoMeta;
      actTitle: string;
      actDate: string;
    }> = [];

    const visitNodeForAttachments = (node: any) => {
      const directFiles = node.attachments || processo.anexos?.[node.key] || [];
      if (directFiles && directFiles.length > 0) {
        const actDate = getActDate(node.key, node.completed);
        directFiles.forEach((file: AnexoMeta) => {
          if (!gatheredAttachments.some(item => item.file.dataUrl === file.dataUrl && item.file.name === file.name)) {
            gatheredAttachments.push({
              file,
              actTitle: node.title,
              actDate
            });
          }
        });
      }

      if (node.subParts) {
        node.subParts.forEach((sp: any) => {
          const spFiles = sp.attachments || processo.anexos?.[sp.key] || [];
          if (spFiles && spFiles.length > 0) {
            const actDate = getActDate(sp.key || '', sp.completed);
            spFiles.forEach((file: AnexoMeta) => {
              if (!gatheredAttachments.some(item => item.file.dataUrl === file.dataUrl && item.file.name === file.name)) {
                gatheredAttachments.push({
                  file,
                  actTitle: sp.title,
                  actDate
                });
              }
            });
          }

          if (sp.subParts) {
            sp.subParts.forEach((nested: any) => {
              const nestedFiles = nested.attachments || processo.anexos?.[nested.key] || [];
              if (nestedFiles && nestedFiles.length > 0) {
                const actDate = getActDate(nested.key || '', nested.completed);
                nestedFiles.forEach((file: AnexoMeta) => {
                  if (!gatheredAttachments.some(item => item.file.dataUrl === file.dataUrl && item.file.name === file.name)) {
                    gatheredAttachments.push({
                      file,
                      actTitle: nested.title,
                      actDate
                    });
                  }
                });
              }
            });
          }
        });
      }
    };

    factosNodes.forEach(visitNodeForAttachments);
    instrucaoNodes.forEach(visitNodeForAttachments);
    decisaoNodes.forEach(visitNodeForAttachments);
    if (processo.revisaoAtiva) {
      revisaoNodes.forEach(visitNodeForAttachments);
    }

    const drawDocumentStamp = (actTitle: string, actDate: string, fileName: string, fileIndex: number) => {
      const stampW = 80;
      const actTitleLines = doc.splitTextToSize(`ATO: ${actTitle.toUpperCase()}`, stampW - 6);
      const fileLabel = `PEÇA PROCESSUAL: #${fileIndex} (${fileName})`;
      const fileLines = doc.splitTextToSize(fileLabel, stampW - 6);
      
      const stampH = 26 + (actTitleLines.length - 1) * 3.5 + (fileLines.length - 1) * 3.5;
      const stampX = pageWidth - margin - stampW;
      const stampY = 18;
      
      doc.setDrawColor(220, 38, 38); 
      doc.setLineWidth(1.2);
      doc.setFillColor(254, 242, 242); 
      doc.roundedRect(stampX, stampY, stampW, stampH, 1.5, 1.5, 'FD');
      
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(220, 38, 38);
      doc.text("CSMJ — CONSELHO SUPERIOR DA MAGISTRATURA", stampX + 3, stampY + 4);
      doc.text("SERVIÇO DE INSPEÇÃO / SECRETARIA JURÍDICA", stampX + 3, stampY + 8);
      
      doc.setLineWidth(0.4);
      doc.line(stampX, stampY + 10, stampX + stampW, stampY + 10);
      
      doc.setFontSize(7.5);
      
      let currentY = stampY + 14;
      actTitleLines.forEach((line: string) => {
        doc.text(line, stampX + 3, currentY);
        currentY += 3.5;
      });
      
      currentY += 1.5;
      doc.text(`REGISTADO EM: ${actDate}`, stampX + 3, currentY);
      currentY += 4;
      
      fileLines.forEach((line: string) => {
        doc.text(line, stampX + 3, currentY);
        currentY += 3.5;
      });
    };

    const drawDocumentFallback = (file: AnexoMeta, actTitle: string, actDate: string, fileIndex: number, currentY: number) => {
      doc.setFillColor(248, 250, 252); 
      doc.setDrawColor(203, 213, 225); 
      doc.setLineWidth(0.6);
      doc.roundedRect(margin, currentY, contentWidth, 130, 2, 2, 'FD');
      
      doc.setFillColor(224, 231, 255); 
      doc.roundedRect(margin + 10, currentY + 12, 16, 16, 2, 2, 'F');
      
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(79, 70, 229);
      doc.text("PDF", margin + 14, currentY + 22);
      
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42); 
      doc.text("DOCUMENTO ANEXO REGISTADO", margin + 32, currentY + 18);
      
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139); 
      doc.text(`Nome do Ficheiro: ${file.name}`, margin + 32, currentY + 23);
      doc.text(`Tamanho: ${(file.size / 1024).toFixed(1)} KB | Tipo: ${file.type || 'application/pdf'}`, margin + 32, currentY + 27);
      
      doc.setDrawColor(226, 232, 240);
      doc.line(margin + 10, currentY + 36, margin + contentWidth - 10, currentY + 36);
      
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(15, 23, 42);
      doc.text("TERMO DE AUTUAÇÃO E CERTIFICAÇÃO DIGITAL:", margin + 12, currentY + 44);
      
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      
      const certText = `Certifica-se formalmente que o documento supramencionado foi regularmente anexado e integrado nos autos do Processo Disciplinar Nº ${processo.numeroProcesso || 'N/D'}, por ordem e sob a égide do ato de instrução "${actTitle.toUpperCase()}", praticado em ${actDate}.\n\nO original digital deste documento encontra-se devidamente preservado, encriptado e custodiado sob custódia arquivística permanente do Conselho Superior da Magistratura Judicial nos termos da lei de processo aplicável.`;
      
      const certLines = doc.splitTextToSize(certText, contentWidth - 24);
      let certY = currentY + 49;
      certLines.forEach((line: string) => {
        doc.text(line, margin + 12, certY);
        certY += 4.5;
      });
      
      if (file.notes) {
        doc.setFillColor(254, 243, 199); 
        doc.setDrawColor(251, 191, 36); 
        doc.roundedRect(margin + 10, certY + 5, contentWidth - 20, 18, 1, 1, 'FD');
        
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(146, 64, 14); 
        doc.text("ANOTAÇÕES ASSOCIADAS:", margin + 14, certY + 10);
        
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.text(`"${file.notes}"`, margin + 14, certY + 14);
        certY += 24;
      } else {
        certY += 10;
      }
      
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text("Pelo Departamento de Fiscalização", margin + 15, certY + 15);
      doc.line(margin + 15, certY + 12, margin + 65, certY + 12); 
      
      doc.text("Pelo Magistrado Instrutor", margin + contentWidth - 65, certY + 15);
      doc.line(margin + contentWidth - 65, certY + 12, margin + contentWidth - 15, certY + 12); 
    };

    const pdfAttachmentsToMerge: Array<{
      file: AnexoMeta;
      actTitle: string;
      actDate: string;
      fileIndex: number;
    }> = [];

    if (gatheredAttachments.length > 0) {
      let fileIdx = 0;
      for (const item of gatheredAttachments) {
        fileIdx++;
        
        const isPdf = item.file.type === 'application/pdf' || item.file.name.toLowerCase().endsWith('.pdf');
        
        if (isPdf) {
          pdfAttachmentsToMerge.push({
            file: item.file,
            actTitle: item.actTitle,
            actDate: item.actDate,
            fileIndex: fileIdx
          });
          continue;
        }

        doc.addPage();
        
        // Running header
        doc.setFontSize(7.5);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(79, 70, 229);
        doc.text("CONSELHO SUPERIOR DA MAGISTRATURA JUDICIAL — ARQUIVO DIGITAL", margin, 12);
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.4);
        doc.line(margin, 14, pageWidth - margin, 14);
        
        drawDocumentStamp(item.actTitle, item.actDate, item.file.name, fileIdx);
        
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text(`ANEXO PROCESSUAL #${fileIdx}`, margin, 32);
        
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(100, 116, 139);
        doc.text(`Ficheiro integrado cronologicamente referente ao ato de instrução praticado.`, margin, 37);
        
        doc.line(margin, 42, pageWidth - margin, 42);
        
        const isImage = item.file.type?.includes('image') || /\.(png|jpe?g|gif|svg|webp)$/i.test(item.file.name);
        
        if (isImage && item.file.dataUrl) {
          const imgSize = await loadImage(item.file.dataUrl);
          const maxW = 170;
          const maxH = 210;
          let scaledW = maxW;
          let scaledH = (imgSize.height / imgSize.width) * maxW;
          if (scaledH > maxH) {
            scaledH = maxH;
            scaledW = (imgSize.width / imgSize.height) * maxH;
          }
          const posX = margin + (maxW - scaledW) / 2;
          const posY = 52 + (maxH - scaledH) / 2;
          
          try {
            let format = 'JPEG';
            if (item.file.type?.includes('png')) format = 'PNG';
            doc.addImage(item.file.dataUrl, format, posX, posY, scaledW, scaledH);
          } catch (err) {
            console.error("Error adding image to PDF:", err);
            drawDocumentFallback(item.file, item.actTitle, item.actDate, fileIdx, 52);
          }
        } else {
          drawDocumentFallback(item.file, item.actTitle, item.actDate, fileIdx, 52);
        }
      }
    }

    // Footers
    const totalPages = doc.internal.pages.length - 1;
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(148, 163, 184);
      doc.text(`Página ${i} de ${totalPages}`, pageWidth - margin - 20, 287);
      doc.text("Conselho Superior da Magistratura Judicial — Portal de Processos Disciplinares", margin, 287);
    }

    // PDF Merging logic using pdf-lib
    const mainPdfBytes = doc.output('arraybuffer');
    
    if (pdfAttachmentsToMerge.length === 0) {
      doc.save(`Esquema_Timeline_${processo.numeroProcesso || 'Processo'}.pdf`);
      return;
    }

    try {
      const finalPdfDoc = await PDFDocument.create();
      const mainDoc = await PDFDocument.load(new Uint8Array(mainPdfBytes));
      const copiedMainPages = await finalPdfDoc.copyPages(mainDoc, mainDoc.getPageIndices());
      copiedMainPages.forEach(p => finalPdfDoc.addPage(p));
      
      for (const att of pdfAttachmentsToMerge) {
        try {
          let base64String = att.file.dataUrl;
          if (base64String.includes('base64,')) {
            base64String = base64String.split('base64,')[1];
          }
          
          const attDoc = await PDFDocument.load(base64String);
          
          if (attDoc.getPageCount() > 0) {
            const firstPage = attDoc.getPages()[0];
            const { width, height } = firstPage.getSize();
            
            const fontBold = await attDoc.embedFont(StandardFonts.HelveticaBold);
            
            const factor = 72 / 25.4;
            const marginVal = 20 * factor;
            const stampW = 80 * factor;
            
            const wrapText = (text: string, maxWidth: number, fontSize: number): string[] => {
              const words = text.split(' ');
              const lines: string[] = [];
              let currentLine = '';
              for (const word of words) {
                const testLine = currentLine ? `${currentLine} ${word}` : word;
                const testWidth = fontBold.widthOfTextAtSize(testLine, fontSize);
                if (testWidth > maxWidth) {
                  lines.push(currentLine);
                  currentLine = word;
                } else {
                  currentLine = testLine;
                }
              }
              if (currentLine) lines.push(currentLine);
              return lines;
            };
            
            const actTitleLines = wrapText(`ATO: ${att.actTitle.toUpperCase()}`, stampW - 12, 7.5);
            const fileLabel = `PEÇA PROCESSUAL: #${att.fileIndex} (${att.file.name})`;
            const fileLines = wrapText(fileLabel, stampW - 12, 7.5);
            
            const stampH = 28 * factor + (actTitleLines.length - 1) * 9 + (fileLines.length - 1) * 9;
            const stampX = width - marginVal - stampW;
            const stampY = height - marginVal - stampH;
            
            firstPage.drawRectangle({
              x: stampX,
              y: stampY,
              width: stampW,
              height: stampH,
              borderColor: rgb(220 / 255, 38 / 255, 38 / 255),
              borderWidth: 1.5,
              color: rgb(254 / 255, 242 / 255, 242 / 255),
            });
            
            let currentY = stampY + stampH - 12;
            
            firstPage.drawText("CSMJ — CONSELHO SUPERIOR DA MAGISTRATURA", {
              x: stampX + 8,
              y: currentY,
              size: 7,
              font: fontBold,
              color: rgb(220 / 255, 38 / 255, 38 / 255),
            });
            currentY -= 10;
            
            firstPage.drawText("SERVIÇO DE INSPEÇÃO / SECRETARIA JURÍDICA", {
              x: stampX + 8,
              y: currentY,
              size: 7,
              font: fontBold,
              color: rgb(220 / 255, 38 / 255, 38 / 255),
            });
            currentY -= 6;
            
            firstPage.drawLine({
              start: { x: stampX, y: currentY },
              end: { x: stampX + stampW, y: currentY },
              thickness: 0.5,
              color: rgb(220 / 255, 38 / 255, 38 / 255),
            });
            currentY -= 12;
            
            for (const line of actTitleLines) {
              firstPage.drawText(line, {
                x: stampX + 8,
                y: currentY,
                size: 7.5,
                font: fontBold,
                color: rgb(220 / 255, 38 / 255, 38 / 255),
              });
              currentY -= 9;
            }
            currentY -= 2;
            
            firstPage.drawText(`REGISTADO EM: ${att.actDate}`, {
              x: stampX + 8,
              y: currentY,
              size: 7.5,
              font: fontBold,
              color: rgb(220 / 255, 38 / 255, 38 / 255),
            });
            currentY -= 11;
            
            for (const line of fileLines) {
              firstPage.drawText(line, {
                x: stampX + 8,
                y: currentY,
                size: 7.5,
                font: fontBold,
                color: rgb(220 / 255, 38 / 255, 38 / 255),
              });
              currentY -= 9;
            }
          }
          
          const attPages = await finalPdfDoc.copyPages(attDoc, attDoc.getPageIndices());
          attPages.forEach(p => finalPdfDoc.addPage(p));
        } catch (err) {
          console.error(`Error loading/merging attachment PDF ${att.file.name}:`, err);
          const page = finalPdfDoc.addPage();
          const fontBold = await finalPdfDoc.embedFont(StandardFonts.HelveticaBold);
          page.drawText(`Erro ao integrar o documento PDF: ${att.file.name}`, { x: 50, y: 500, size: 12, font: fontBold });
        }
      }
      
      const finalPdfBytes = await finalPdfDoc.save();
      const blob = new Blob([finalPdfBytes], { type: 'application/pdf' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `Esquema_Timeline_${processo.numeroProcesso || 'Processo'}.pdf`;
      link.click();
    } catch (err) {
      console.error("Error generating merged PDF with pdf-lib:", err);
      doc.save(`Esquema_Timeline_${processo.numeroProcesso || 'Processo'}.pdf`);
    }
  };

  const handleExportComplianceReport = async () => {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4'
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 20;
    const contentWidth = pageWidth - (margin * 2);
    let y = 20;

    const getActDate = (key: string, isCompleted?: boolean): string => {
      if (!key) {
        return isCompleted ? (processo.dataProcesso ? new Date(processo.dataProcesso).toLocaleDateString('pt-PT') : new Date(processo.updatedAt).toLocaleDateString('pt-PT')) : 'Pendente';
      }
      if (processo.datasAtos?.[key]) {
        return new Date(processo.datasAtos[key]).toLocaleDateString('pt-PT');
      }
      if (key === 'step1') {
        return processo.dataProcesso ? new Date(processo.dataProcesso).toLocaleDateString('pt-PT') : 'N/D';
      }

      // Composite phase key resolution
      const compositeMap: { [key: string]: string[] } = {
        'mediocre_fase1': ['m1', 'm2', 'm3', 'm4'],
        'mediocre_fase2': ['m5', 'm6', 'm7'],
        'mediocre_fase3': ['m8', 'm9', 'm10', 'm11'],
        'pre_instrucao': ['i1', 'i2', 'i3'],
        'pre_instrucao_csmj': ['c3', 'i1', 'i2', 'i3'],
        'pre_instrucao_participacao': ['p6', 'i1', 'i2', 'i3'],
        'preliminares_inspecao': ['i_reg', 'i_dist', 'i_prop', 'i_conv'],
        'preliminares_csmj': ['c1', 'c2'],
        'preliminares_participacao': ['p1', 'p2', 'p3', 'p4', 'p5'],
        'diligencias_fase': ['dil_instrutor', 'dil_arguido', 'dil_aceites', 'dil_nao_aceites', 'recursoDecisaoInstrutor', 'diligenciasDeterminadasRecurso'],
        'conclusao_instrucao_fase': ['acusao_elaboracao', 'acusao_enviada', 'acusao_conser', 'acusao_defesa_doc', 'acusao_relatorio_final_doc', 'acusao_apresentacao_dl_doc', 'conclusaoIndicios', 'relatorio_final', 'apres_dep_legal', 'dl_remessa_plenario_doc', 'dl_decide_devolucao_doc', 'dl_devolucao_instrutor_doc', 'dl_sana_inconsistencia_doc'],
        'fase_decisao_csmj': ['fase_parecer', 'fase_envio_pres', 'fase_convocacao', 'convocaoDecisao', 'fase_comunicacao_arguido_doc'],
        'revisao_decisoes_disciplinares': ['revisao_csmj_delibera', 'revisao_comunicacao_arguido', 'revisao_arquivada']
      };

      if (compositeMap[key]) {
        const childDates = compositeMap[key]
          .map(ck => processo.datasAtos?.[ck])
          .filter(Boolean)
          .map(d => new Date(d!));
        if (childDates.length > 0) {
          const maxDate = new Date(Math.max(...childDates.map(d => d.getTime())));
          return maxDate.toLocaleDateString('pt-PT');
        }
      }

      if (isCompleted) {
        return processo.dataProcesso ? new Date(processo.dataProcesso).toLocaleDateString('pt-PT') : new Date(processo.updatedAt).toLocaleDateString('pt-PT');
      }

      return 'Pendente';
    };

    // Helper for structured text wrapping
    const addText = (
      text: string, 
      fontSize: number, 
      isBold: boolean, 
      color: [number, number, number], 
      spacingBefore = 2, 
      spacingAfter = 3, 
      indent = 0,
      align: 'left' | 'center' | 'right' = 'left'
    ) => {
      doc.setFontSize(fontSize);
      doc.setFont('helvetica', isBold ? 'bold' : 'normal');
      doc.setTextColor(color[0], color[1], color[2]);
      
      if (y > 270) {
        doc.addPage();
        y = 20;
      }

      y += spacingBefore;
      
      const lines = doc.splitTextToSize(text, contentWidth - indent);
      lines.forEach((line: string) => {
        if (y > 270) {
          doc.addPage();
          y = 20;
        }
        let posX = margin + indent;
        if (align === 'center') {
          posX = margin + (contentWidth - doc.getTextWidth(line)) / 2;
        } else if (align === 'right') {
          posX = margin + contentWidth - doc.getTextWidth(line);
        }
        doc.text(line, posX, y);
        y += (fontSize * 0.35) + 1.2;
      });

      y += spacingAfter;
    };

    // ==========================================
    // PAGE 1: FOLHA DE ROSTO REGULAMENTAR (COVER PAGE)
    // ==========================================
    
    // 1. Draw elegant double border around first page
    doc.setDrawColor(30, 41, 59); // slate-800
    doc.setLineWidth(0.75);
    doc.rect(12, 12, pageWidth - 24, pageHeight - 24);
    doc.setLineWidth(0.25);
    doc.rect(13.5, 13.5, pageWidth - 27, pageHeight - 27);

    y = 25;

    // Official Stamp "CARIMBO DE REGISTO E TRÂMITE"
    const badge = getStatusBadge();
    doc.setDrawColor(220, 38, 38); // Red
    doc.setLineWidth(1.2);
    doc.setFillColor(254, 242, 242); // Red light background
    doc.roundedRect(pageWidth - margin - 55, y, 55, 23, 1, 1, 'FD');
    
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(220, 38, 38);
    doc.text("CSMJ — INSPECÇÃO DE JUDICIAL", pageWidth - margin - 52, y + 5);
    
    doc.setFontSize(8.5);
    doc.text(`FASE REGULAMENTAR:`, pageWidth - margin - 52, y + 11);
    doc.text(`${badge.text.toUpperCase()}`, pageWidth - margin - 52, y + 15);
    
    const finalStampDate = processo.datasAtos?.['convocaoDecisao'] || processo.datasAtos?.['arquivado'] || new Date(processo.updatedAt).toLocaleDateString('pt-PT');
    doc.setFontSize(8);
    doc.text(`DATA: ${finalStampDate}`, pageWidth - margin - 52, y + 20);

    // State Emblem Text Placeholder
    addText("CONSELHO SUPERIOR DA MAGISTRATURA JUDICIAL", 12, true, [30, 41, 59], 0, 1, 0, 'center');
    addText("SERVIÇO DE INSPEÇÃO JUDICIAL", 9.5, true, [71, 85, 105], 0, 1, 0, 'center');
    addText("DEPARTAMENTO JURÍDICO", 8.5, false, [100, 116, 139], 0, 6, 0, 'center');

    // Divider
    doc.setDrawColor(226, 232, 240); // border-slate-200
    doc.setLineWidth(0.5);
    doc.line(margin + 15, y, margin + contentWidth - 15, y);
    y += 10;

    // Report Title
    addText("RELATÓRIO DE CONFORMIDADE REGULAMENTAR", 15, true, [79, 70, 229], 0, 2, 0, 'center'); // indigo-600
    addText("FOLHA DE ROSTO & HISTÓRICO INTEGRAL DE TRAMITAÇÃO", 9.5, true, [15, 23, 42], 0, 8, 0, 'center');

    // Box Header: FICHA TÉCNICA
    y += 5;
    doc.setFillColor(248, 250, 252); // slate-50
    doc.setDrawColor(203, 213, 225); // slate-300
    doc.setLineWidth(0.3);
    doc.roundedRect(margin, y, contentWidth, 68, 3, 3, 'FD');

    let boxY = y + 6;
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(30, 41, 59);
    doc.text("FICHA TÉCNICA DO PROCESSO DISCIPLINAR", margin + 6, boxY);
    
    doc.setDrawColor(226, 232, 240);
    doc.line(margin + 6, boxY + 2, margin + contentWidth - 6, boxY + 2);
    boxY += 9;

    doc.setFontSize(9);
    const labelColor = [100, 116, 139];
    const valColor = [15, 23, 42];

    const drawMetaLine = (label: string, value: string, nextLabel?: string, nextValue?: string) => {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(labelColor[0], labelColor[1], labelColor[2]);
      doc.text(label, margin + 6, boxY);
      
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(valColor[0], valColor[1], valColor[2]);
      doc.text(value, margin + 45, boxY);

      if (nextLabel && nextValue) {
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(labelColor[0], labelColor[1], labelColor[2]);
        doc.text(nextLabel, margin + contentWidth / 2 + 5, boxY);
        
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(valColor[0], valColor[1], valColor[2]);
        doc.text(nextValue, margin + contentWidth / 2 + 40, boxY);
      }
      boxY += 6.5;
    };

    drawMetaLine("N.º do Processo:", processo.numeroProcesso || 'N/D', "Data de Autuação:", processo.dataProcesso ? new Date(processo.dataProcesso).toLocaleDateString('pt-PT') : 'N/D');
    drawMetaLine("Arguido:", processo.nomeArguido || 'N/D', "N.U.I.T.:", processo.nuitArguido || 'N/D');
    drawMetaLine("Categoria / Cargo:", processo.cargoArguido ? processo.cargoArguido.toUpperCase() : 'N/D', "Tribunal de Origem:", processo.tribunal || 'N/D');
    drawMetaLine("Instrutor Nome:", processo.instrutorNome || 'Não Atribuído', "Estado Atual:", badge.text.toUpperCase());
    drawMetaLine("Tipo de Facto:", processo.tipoFacto || 'Não Especificado', "Última Modif.:", new Date(processo.updatedAt).toLocaleDateString('pt-PT'));

    y += 72;

    // Checklist Section
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(30, 41, 59);
    doc.text("AVALIAÇÃO DE REQUISITOS REGULAMENTARES E CONFORMIDADE", margin, y);
    
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + 2, margin + contentWidth, y + 2);
    y += 7;

    const complianceList = [
      { key: 'Autuação do Processo', val: 'CONFORME (AUTUADO)', desc: 'Preâmbulo consolidado e factos catalogados em sistema regulamentar da magistratura.' },
      { key: 'Instauração da Instrução', val: processo.iniciarInstrucao ? 'CONFORME (INICIADO)' : 'PENDENTE', desc: 'Despacho de abertura e nomeação oficial do magistrado instrutor.' },
      { key: 'Notificação do Arguido', val: (processo.instrucaoFases?.i3) ? 'CONFORME (NOTIFICADO)' : 'PENDENTE/EM CURSO', desc: 'Notificação formal com cópia de acusação para apresentação de defesa dentro do prazo.' },
      { key: 'Diligências / Provas', val: (processo.diligenciasInstrutor || processo.diligenciasArguido) ? 'REALIZADO' : 'PENDENTE/NÃO INICIADO', desc: 'Audição de testemunhas, exames periciais, inquirição de factos e acareações.' },
      { key: 'Parecer do Departamento Legal', val: (processo.apresentacaoDL || processo.acusaoApresentacaoDL) ? 'CONFORME (EMITIDO)' : 'PENDENTE', desc: 'Controlo jurídico estrito de conformidade da acusação ou proposta de arquivamento.' },
      { key: 'Deliberação do Plenário', val: processo.convocaoDecisao ? `DELIBERADO (${processo.convocaoDecisao.toUpperCase()})` : 'PENDENTE', desc: 'Deliberação final em reunião plenária do CSMJ e notificação do acórdão definitivo.' },
    ];

    complianceList.forEach((item) => {
      if (y > 255) {
        doc.addPage();
        y = 20;
      }
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(`• ${item.key}:`, margin, y);

      const statusColor = item.val.includes('CONFORME') || item.val.includes('REALIZADO') || item.val.includes('DELIBERADO') ? [16, 124, 65] : [180, 83, 9]; // green vs amber
      
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(statusColor[0], statusColor[1], statusColor[2]);
      doc.text(item.val, margin + 65, y);

      // Wrap the description on the next line (indented by 6mm) to completely avoid overflowing the page width!
      y += 4.5;
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.setFontSize(8);
      const descLines = doc.splitTextToSize(item.desc, contentWidth - 8);
      descLines.forEach((line: string) => {
        if (y > 270) {
          doc.addPage();
          y = 20;
        }
        doc.text(line, margin + 6, y);
        y += 4;
      });
      y += 2.5; // space between items
    });

    // Auditor Statement & Signatures
    y += 8;
    if (y > 245) {
      doc.addPage();
      y = 25;
    }

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, y, contentWidth, 36, 2, 2, 'FD');

    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(30, 41, 59);
    doc.text("DECLARAÇÃO DE TRÂMITE REGULAMENTAR", margin + 6, y + 6);
    
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    const declText = "Certifica-se que o presente documento reflete integralmente o histórico de eventos, atos e anexos de prova associados digitalmente a este processo disciplinar, em estrita conformidade com as exigências orgânicas e prazos previstos na lei disciplinar de magistratura.";
    const declLines = doc.splitTextToSize(declText, contentWidth - 12);
    let declY = y + 11;
    declLines.forEach((l: string) => {
      doc.text(l, margin + 6, declY);
      declY += 4.5;
    });

    y += 45;
    if (y > 265) {
      doc.addPage();
      y = 30;
    }

    // Signatures
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text("DOCUMENTO EMITIDO AUTOMATICAMENTE EM:", margin, y);
    doc.setFont('helvetica', 'normal');
    doc.text(new Date().toLocaleString('pt-PT'), margin + 70, y);

    y += 15;
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.line(margin + 5, y, margin + 75, y);
    doc.line(margin + contentWidth - 75, y, margin + contentWidth - 5, y);

    y += 4;
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(30, 41, 59);
    doc.text("O Inspetor / Relator de Conformidade", margin + 15, y);
    doc.text("O Diretor do Departamento Jurídico", margin + contentWidth - 65, y);

    // ==========================================
    // PAGE 2: INDEX OF ATTACHED DOCUMENTS (PEÇAS PROCESSUAIS)
    // ==========================================
    doc.addPage();
    y = 25;

    // Header for pages 2+
    const drawRunningHeader = () => {
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(148, 163, 184);
      doc.text(`AUDIT TRAIL DE PROCESSO  |  PROCESSO DISCIPLINAR N.º ${processo.numeroProcesso || 'N/D'}`, margin, 15);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.line(margin, 17, margin + contentWidth, 17);
    };

    drawRunningHeader();

    addText("ÍNDICE DE DOCUMENTOS ANEXADOS (PEÇAS PROCESSUAIS)", 12, true, [15, 23, 42], 4, 3);
    addText("Este índice cataloga formalmente todas as peças processuais e anexos físicos digitalizados e associados ao processo:", 9, false, [100, 116, 139], 0, 4);

    let docCount = 0;
    // Walk through all attachments across all steps
    for (const [key, files] of Object.entries(processo.anexos || {})) {
      if (files && files.length > 0) {
        files.forEach((file: any) => {
          docCount++;
          if (y > 255) {
            doc.addPage();
            drawRunningHeader();
            y = 25;
          }
          const actDate = getActDate(key, true);
          
          doc.setFontSize(9);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(15, 23, 42);
          doc.text(`Peça #${docCount}: ${file.name}`, margin, y);
          
          doc.setFont('helvetica', 'normal');
          doc.setTextColor(71, 85, 105);
          doc.text(`— Categoria/Fase: ${key.toUpperCase()} | Tamanho: ${(file.size / 1024).toFixed(1)} KB | Registado em: ${actDate}`, margin + 5, y + 4.5);
          y += 10;
        });
      }
    }

    if (docCount === 0) {
      addText("Não foram localizadas peças processuais ou documentos físicos anexados ao processo disciplinar até à presente data.", 9.5, false, [100, 116, 139], 1, 4, 4);
    }

    y += 5;

    // ==========================================
    // PAGE 3+: COMPLETE CHRONOLOGICAL LOG
    // ==========================================
    if (y > 230) {
      doc.addPage();
      y = 25;
      drawRunningHeader();
    }

    addText("ANEXO: HISTÓRICO INTEGRAL DE TRAMITAÇÃO (AUDIT TRAIL)", 12, true, [15, 23, 42], 4, 3);
    addText("Abaixo encontra-se a descrição de todos os passos, registos, sub-atos e ficheiros de prova recolhidos:", 9, false, [100, 116, 139], 0, 4);

    const renderChapter = (title: string, nodes: any[]) => {
      if (nodes.length === 0) return;
      
      if (y > 250) {
        doc.addPage();
        drawRunningHeader();
        y = 25;
      }

      addText(title, 11, true, [79, 70, 229], 3, 2);
      
      nodes.forEach((node) => {
        const statusText = node.completed ? "[CONCLUÍDO]" : node.active ? "[EM CURSO]" : "[PENDENTE]";
        const statusColor: [number, number, number] = node.completed ? [16, 124, 65] : node.active ? [79, 70, 229] : [100, 116, 139];
        const actDate = getActDate(node.key, node.completed);
        
        if (y > 255) {
          doc.addPage();
          drawRunningHeader();
          y = 25;
        }

        addText(`• Atividade: ${node.title} — ${statusText} [Data de Prática: ${actDate}]`, 9.5, true, statusColor, 1.5, 0.5, 4);
        if (node.description) {
          addText(node.description, 8.5, false, [71, 85, 105], 0, 1, 8);
        }

        // List associated annexes
        const nodeAnexosKey = node.key || '';
        const nodeAnexos = processo.anexos?.[nodeAnexosKey] || [];
        if (nodeAnexos.length > 0) {
          addText(`   Anexos carregados:`, 8, true, [15, 23, 42], 0.5, 0.5, 8);
          nodeAnexos.forEach((file: any) => {
            const sizeKb = (file.size / 1024).toFixed(1);
            addText(`   📄 [PEÇA INDEPENDENTE] ${file.name} (${sizeKb} KB)`, 8, false, [79, 70, 229], 0.2, 0.2, 12);
          });
          y += 1;
        }

        // List associated notes
        const nodeNotes = (processo.notes || []).filter(n => n.nodeKey === nodeAnexosKey);
        if (nodeNotes.length > 0) {
          addText(`   Notas e observações registadas:`, 8, true, [15, 23, 42], 0.5, 0.5, 8);
          nodeNotes.forEach((note) => {
            const noteDate = new Date(note.createdAt).toLocaleDateString('pt-PT');
            addText(`   💬 [${noteDate} por ${note.author}]: "${note.text}"`, 8, false, [100, 116, 139], 0.2, 0.2, 12);
          });
          y += 1;
        }

        if (node.subParts) {
          node.subParts.forEach((sp: any) => {
            const spStatus = sp.completed ? "[CONCLUÍDO]" : sp.active ? "[EM CURSO]" : "[PENDENTE]";
            const spColor: [number, number, number] = sp.completed ? [16, 124, 65] : sp.active ? [79, 70, 229] : [100, 116, 139];
            const spDate = getActDate(sp.key || '', sp.completed);
            
            if (y > 255) {
              doc.addPage();
              drawRunningHeader();
              y = 25;
            }

            addText(`  - Sub-ato: ${sp.title} — ${spStatus} [Data de Prática: ${spDate}]`, 8.5, true, spColor, 1, 0.5, 8);
            if (sp.description) {
              addText(sp.description, 8, false, [100, 116, 139], 0, 0.5, 12);
            }

            // Sub-part annexes
            const spAnexosKey = sp.key || '';
            const spAnexos = processo.anexos?.[spAnexosKey] || [];
            if (spAnexos.length > 0) {
              addText(`     Anexos carregados:`, 7.5, true, [15, 23, 42], 0.5, 0.5, 12);
              spAnexos.forEach((file: any) => {
                const sizeKb = (file.size / 1024).toFixed(1);
                addText(`     📄 [PEÇA DIGITALIZADA] ${file.name} (${sizeKb} KB)`, 7.5, false, [79, 70, 229], 0.2, 0.2, 16);
              });
              y += 1;
            }

            // Sub-part notes
            const spNotes = (processo.notes || []).filter(n => n.nodeKey === spAnexosKey);
            if (spNotes.length > 0) {
              addText(`     Notas registadas:`, 7.5, true, [15, 23, 42], 0.5, 0.5, 12);
              spNotes.forEach((note) => {
                const noteDate = new Date(note.createdAt).toLocaleDateString('pt-PT');
                addText(`     💬 [${noteDate} por ${note.author}]: "${note.text}"`, 7.5, false, [100, 116, 139], 0.2, 0.2, 16);
              });
              y += 1;
            }
          });
        }
      });
      y += 2;
    };

    renderChapter("CAPÍTULO I: CONHECIMENTO DOS FACTOS", factosNodes);
    renderChapter("CAPÍTULO II: FASE DA INSTRUÇÃO", instrucaoNodes);
    renderChapter("CAPÍTULO III: FASE DA DECISÃO", decisaoNodes);
    
    if (processo.revisaoAtiva) {
      renderChapter("CAPÍTULO IV: REVISÃO DO PROCESSO", revisaoNodes);
    }

    // ==========================================
    // SEÇÃO DE DOCUMENTOS INTEGRADOS (POR ORDEM DOS ATOS) - RELATÓRIO
    // ==========================================
    const gatheredAttachments: Array<{
      file: AnexoMeta;
      actTitle: string;
      actDate: string;
    }> = [];

    const visitNodeForAttachments = (node: any) => {
      const directFiles = node.attachments || processo.anexos?.[node.key] || [];
      if (directFiles && directFiles.length > 0) {
        const actDate = getActDate(node.key, node.completed);
        directFiles.forEach((file: AnexoMeta) => {
          if (!gatheredAttachments.some(item => item.file.dataUrl === file.dataUrl && item.file.name === file.name)) {
            gatheredAttachments.push({
              file,
              actTitle: node.title,
              actDate
            });
          }
        });
      }

      if (node.subParts) {
        node.subParts.forEach((sp: any) => {
          const spFiles = sp.attachments || processo.anexos?.[sp.key] || [];
          if (spFiles && spFiles.length > 0) {
            const actDate = getActDate(sp.key || '', sp.completed);
            spFiles.forEach((file: AnexoMeta) => {
              if (!gatheredAttachments.some(item => item.file.dataUrl === file.dataUrl && item.file.name === file.name)) {
                gatheredAttachments.push({
                  file,
                  actTitle: sp.title,
                  actDate
                });
              }
            });
          }

          if (sp.subParts) {
            sp.subParts.forEach((nested: any) => {
              const nestedFiles = nested.attachments || processo.anexos?.[nested.key] || [];
              if (nestedFiles && nestedFiles.length > 0) {
                const actDate = getActDate(nested.key || '', nested.completed);
                nestedFiles.forEach((file: AnexoMeta) => {
                  if (!gatheredAttachments.some(item => item.file.dataUrl === file.dataUrl && item.file.name === file.name)) {
                    gatheredAttachments.push({
                      file,
                      actTitle: nested.title,
                      actDate
                    });
                  }
                });
              }
            });
          }
        });
      }
    };

    factosNodes.forEach(visitNodeForAttachments);
    instrucaoNodes.forEach(visitNodeForAttachments);
    decisaoNodes.forEach(visitNodeForAttachments);
    if (processo.revisaoAtiva) {
      revisaoNodes.forEach(visitNodeForAttachments);
    }

    const drawDocumentStamp = (actTitle: string, actDate: string, fileName: string, fileIndex: number) => {
      const stampW = 80;
      const actTitleLines = doc.splitTextToSize(`ATO: ${actTitle.toUpperCase()}`, stampW - 6);
      const fileLabel = `PEÇA PROCESSUAL: #${fileIndex} (${fileName})`;
      const fileLines = doc.splitTextToSize(fileLabel, stampW - 6);
      
      const stampH = 26 + (actTitleLines.length - 1) * 3.5 + (fileLines.length - 1) * 3.5;
      const stampX = pageWidth - margin - stampW;
      const stampY = 18;
      
      doc.setDrawColor(220, 38, 38); 
      doc.setLineWidth(1.2);
      doc.setFillColor(254, 242, 242); 
      doc.roundedRect(stampX, stampY, stampW, stampH, 1.5, 1.5, 'FD');
      
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(220, 38, 38);
      doc.text("CSMJ — CONSELHO SUPERIOR DA MAGISTRATURA", stampX + 3, stampY + 4);
      doc.text("SERVIÇO DE INSPEÇÃO / SECRETARIA JURÍDICA", stampX + 3, stampY + 8);
      
      doc.setLineWidth(0.4);
      doc.line(stampX, stampY + 10, stampX + stampW, stampY + 10);
      
      doc.setFontSize(7.5);
      
      let currentY = stampY + 14;
      actTitleLines.forEach((line: string) => {
        doc.text(line, stampX + 3, currentY);
        currentY += 3.5;
      });
      
      currentY += 1.5;
      doc.text(`REGISTADO EM: ${actDate}`, stampX + 3, currentY);
      currentY += 4;
      
      fileLines.forEach((line: string) => {
        doc.text(line, stampX + 3, currentY);
        currentY += 3.5;
      });
    };

    const drawDocumentFallback = (file: AnexoMeta, actTitle: string, actDate: string, fileIndex: number, currentY: number) => {
      doc.setFillColor(248, 250, 252); 
      doc.setDrawColor(203, 213, 225); 
      doc.setLineWidth(0.6);
      doc.roundedRect(margin, currentY, contentWidth, 130, 2, 2, 'FD');
      
      doc.setFillColor(224, 231, 255); 
      doc.roundedRect(margin + 10, currentY + 12, 16, 16, 2, 2, 'F');
      
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(79, 70, 229);
      doc.text("PDF", margin + 14, currentY + 22);
      
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42); 
      doc.text("DOCUMENTO ANEXO REGISTADO", margin + 32, currentY + 18);
      
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139); 
      doc.text(`Nome do Ficheiro: ${file.name}`, margin + 32, currentY + 23);
      doc.text(`Tamanho: ${(file.size / 1024).toFixed(1)} KB | Tipo: ${file.type || 'application/pdf'}`, margin + 32, currentY + 27);
      
      doc.setDrawColor(226, 232, 240);
      doc.line(margin + 10, currentY + 36, margin + contentWidth - 10, currentY + 36);
      
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(15, 23, 42);
      doc.text("TERMO DE AUTUAÇÃO E CERTIFICAÇÃO DIGITAL:", margin + 12, currentY + 44);
      
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      
      const certText = `Certifica-se formalmente que o documento supramencionado foi regularmente anexado e integrado nos autos do Processo Disciplinar Nº ${processo.numeroProcesso || 'N/D'}, por ordem e sob a égide do ato de instrução "${actTitle.toUpperCase()}", praticado em ${actDate}.\n\nO original digital deste documento encontra-se devidamente preservado, encriptado e custodiado sob custódia arquivística permanente do Conselho Superior da Magistratura Judicial nos termos da lei de processo aplicável.`;
      
      const certLines = doc.splitTextToSize(certText, contentWidth - 24);
      let certY = currentY + 49;
      certLines.forEach((line: string) => {
        doc.text(line, margin + 12, certY);
        certY += 4.5;
      });
      
      if (file.notes) {
        doc.setFillColor(254, 243, 199); 
        doc.setDrawColor(251, 191, 36); 
        doc.roundedRect(margin + 10, certY + 5, contentWidth - 20, 18, 1, 1, 'FD');
        
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(146, 64, 14); 
        doc.text("ANOTAÇÕES ASSOCIADAS:", margin + 14, certY + 10);
        
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.text(`"${file.notes}"`, margin + 14, certY + 14);
        certY += 24;
      } else {
        certY += 10;
      }
      
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text("Pelo Departamento de Fiscalização", margin + 15, certY + 15);
      doc.line(margin + 15, certY + 12, margin + 65, certY + 12); 
      
      doc.text("Pelo Magistrado Instrutor", margin + contentWidth - 65, certY + 15);
      doc.line(margin + contentWidth - 65, certY + 12, margin + contentWidth - 15, certY + 12); 
    };

    const pdfAttachmentsToMerge: Array<{
      file: AnexoMeta;
      actTitle: string;
      actDate: string;
      fileIndex: number;
    }> = [];

    if (gatheredAttachments.length > 0) {
      let fileIdx = 0;
      for (const item of gatheredAttachments) {
        fileIdx++;
        
        const isPdf = item.file.type === 'application/pdf' || item.file.name.toLowerCase().endsWith('.pdf');
        
        if (isPdf) {
          pdfAttachmentsToMerge.push({
            file: item.file,
            actTitle: item.actTitle,
            actDate: item.actDate,
            fileIndex: fileIdx
          });
          continue;
        }

        doc.addPage();
        
        // Running header
        doc.setFontSize(7.5);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(79, 70, 229);
        doc.text("CONSELHO SUPERIOR DA MAGISTRATURA JUDICIAL — ARQUIVO DIGITAL", margin, 12);
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.4);
        doc.line(margin, 14, pageWidth - margin, 14);
        
        drawDocumentStamp(item.actTitle, item.actDate, item.file.name, fileIdx);
        
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text(`ANEXO PROCESSUAL #${fileIdx}`, margin, 32);
        
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(100, 116, 139);
        doc.text(`Ficheiro integrado cronologicamente referente ao ato de instrução praticado.`, margin, 37);
        
        doc.line(margin, 42, pageWidth - margin, 42);
        
        const isImage = item.file.type?.includes('image') || /\.(png|jpe?g|gif|svg|webp)$/i.test(item.file.name);
        
        if (isImage && item.file.dataUrl) {
          const imgSize = await loadImage(item.file.dataUrl);
          const maxW = 170;
          const maxH = 210;
          let scaledW = maxW;
          let scaledH = (imgSize.height / imgSize.width) * maxW;
          if (scaledH > maxH) {
            scaledH = maxH;
            scaledW = (imgSize.width / imgSize.height) * maxH;
          }
          const posX = margin + (maxW - scaledW) / 2;
          const posY = 52 + (maxH - scaledH) / 2;
          
          try {
            let format = 'JPEG';
            if (item.file.type?.includes('png')) format = 'PNG';
            doc.addImage(item.file.dataUrl, format, posX, posY, scaledW, scaledH);
          } catch (err) {
            console.error("Error adding image to PDF:", err);
            drawDocumentFallback(item.file, item.actTitle, item.actDate, fileIdx, 52);
          }
        } else {
          drawDocumentFallback(item.file, item.actTitle, item.actDate, fileIdx, 52);
        }
      }
    }

    // Footers across all pages
    const totalPages = doc.internal.pages.length - 1;
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      
      // Page frame border for page 1 is already custom drawn. Let's add running footers to all pages.
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(148, 163, 184);
      doc.text(`Página ${i} de ${totalPages}`, pageWidth - margin - 15, 285);
      doc.text("Conselho Superior da Magistratura Judicial — Relatório de Conformidade Regulamentar", margin, 285);
    }

    // PDF Merging logic using pdf-lib
    const mainPdfBytes = doc.output('arraybuffer');
    
    if (pdfAttachmentsToMerge.length === 0) {
      doc.save(`Relatorio_Conformidade_${processo.numeroProcesso || 'Processo'}.pdf`);
      return;
    }

    try {
      const finalPdfDoc = await PDFDocument.create();
      const mainDoc = await PDFDocument.load(new Uint8Array(mainPdfBytes));
      const copiedMainPages = await finalPdfDoc.copyPages(mainDoc, mainDoc.getPageIndices());
      copiedMainPages.forEach(p => finalPdfDoc.addPage(p));
      
      for (const att of pdfAttachmentsToMerge) {
        try {
          let base64String = att.file.dataUrl;
          if (base64String.includes('base64,')) {
            base64String = base64String.split('base64,')[1];
          }
          
          const attDoc = await PDFDocument.load(base64String);
          
          if (attDoc.getPageCount() > 0) {
            const firstPage = attDoc.getPages()[0];
            const { width, height } = firstPage.getSize();
            
            const fontBold = await attDoc.embedFont(StandardFonts.HelveticaBold);
            
            const factor = 72 / 25.4;
            const marginVal = 20 * factor;
            const stampW = 80 * factor;
            
            const wrapText = (text: string, maxWidth: number, fontSize: number): string[] => {
              const words = text.split(' ');
              const lines: string[] = [];
              let currentLine = '';
              for (const word of words) {
                const testLine = currentLine ? `${currentLine} ${word}` : word;
                const testWidth = fontBold.widthOfTextAtSize(testLine, fontSize);
                if (testWidth > maxWidth) {
                  lines.push(currentLine);
                  currentLine = word;
                } else {
                  currentLine = testLine;
                }
              }
              if (currentLine) lines.push(currentLine);
              return lines;
            };
            
            const actTitleLines = wrapText(`ATO: ${att.actTitle.toUpperCase()}`, stampW - 12, 7.5);
            const fileLabel = `PEÇA PROCESSUAL: #${att.fileIndex} (${att.file.name})`;
            const fileLines = wrapText(fileLabel, stampW - 12, 7.5);
            
            const stampH = 28 * factor + (actTitleLines.length - 1) * 9 + (fileLines.length - 1) * 9;
            const stampX = width - marginVal - stampW;
            const stampY = height - marginVal - stampH;
            
            firstPage.drawRectangle({
              x: stampX,
              y: stampY,
              width: stampW,
              height: stampH,
              borderColor: rgb(220 / 255, 38 / 255, 38 / 255),
              borderWidth: 1.5,
              color: rgb(254 / 255, 242 / 255, 242 / 255),
            });
            
            let currentY = stampY + stampH - 12;
            
            firstPage.drawText("CSMJ — CONSELHO SUPERIOR DA MAGISTRATURA", {
              x: stampX + 8,
              y: currentY,
              size: 7,
              font: fontBold,
              color: rgb(220 / 255, 38 / 255, 38 / 255),
            });
            currentY -= 10;
            
            firstPage.drawText("SERVIÇO DE INSPEÇÃO / SECRETARIA JURÍDICA", {
              x: stampX + 8,
              y: currentY,
              size: 7,
              font: fontBold,
              color: rgb(220 / 255, 38 / 255, 38 / 255),
            });
            currentY -= 6;
            
            firstPage.drawLine({
              start: { x: stampX, y: currentY },
              end: { x: stampX + stampW, y: currentY },
              thickness: 0.5,
              color: rgb(220 / 255, 38 / 255, 38 / 255),
            });
            currentY -= 12;
            
            for (const line of actTitleLines) {
              firstPage.drawText(line, {
                x: stampX + 8,
                y: currentY,
                size: 7.5,
                font: fontBold,
                color: rgb(220 / 255, 38 / 255, 38 / 255),
              });
              currentY -= 9;
            }
            currentY -= 2;
            
            firstPage.drawText(`REGISTADO EM: ${att.actDate}`, {
              x: stampX + 8,
              y: currentY,
              size: 7.5,
              font: fontBold,
              color: rgb(220 / 255, 38 / 255, 38 / 255),
            });
            currentY -= 11;
            
            for (const line of fileLines) {
              firstPage.drawText(line, {
                x: stampX + 8,
                y: currentY,
                size: 7.5,
                font: fontBold,
                color: rgb(220 / 255, 38 / 255, 38 / 255),
              });
              currentY -= 9;
            }
          }
          
          const attPages = await finalPdfDoc.copyPages(attDoc, attDoc.getPageIndices());
          attPages.forEach(p => finalPdfDoc.addPage(p));
        } catch (err) {
          console.error(`Error loading/merging attachment PDF ${att.file.name}:`, err);
          const page = finalPdfDoc.addPage();
          const fontBold = await finalPdfDoc.embedFont(StandardFonts.HelveticaBold);
          page.drawText(`Erro ao integrar o documento PDF: ${att.file.name}`, { x: 50, y: 500, size: 12, font: fontBold });
        }
      }
      
      const finalPdfBytes = await finalPdfDoc.save();
      const blob = new Blob([finalPdfBytes], { type: 'application/pdf' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `Relatorio_Conformidade_${processo.numeroProcesso || 'Processo'}.pdf`;
      link.click();
    } catch (err) {
      console.error("Error generating merged PDF with pdf-lib:", err);
      doc.save(`Relatorio_Conformidade_${processo.numeroProcesso || 'Processo'}.pdf`);
    }
  };

  // Find current actual state of the selected file in the process so edits and additions reflect live
  const getActiveFile = (): (AnexoMeta & { key?: string }) | null => {
    if (!selectedFile) return null;
    for (const key of Object.keys(processo.anexos || {})) {
      const found = (processo.anexos[key] || []).find(f => f.id === selectedFile.id);
      if (found) return { ...found, key };
    }
    return selectedFile;
  };

  const activeFile = getActiveFile();

  useEffect(() => {
    if (activeFile) {
      setDocNotes(activeFile.notes || '');
    } else {
      setDocNotes('');
    }
  }, [activeFile?.id]);

  useEffect(() => {
    if (!activeFile || !activeFile.dataUrl) {
      setPdfBlobUrl(null);
      return;
    }
    
    const isPdf = activeFile.type?.includes('pdf') || activeFile.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setPdfBlobUrl(null);
      return;
    }

    try {
      const arr = activeFile.dataUrl.split(',');
      if (arr.length < 2) {
        setPdfBlobUrl(null);
        return;
      }
      const mime = arr[0].match(/:(.*?);/)?.[1] || 'application/pdf';
      const bstr = atob(arr[1]);
      let n = bstr.length;
      const u8arr = new Uint8Array(n);
      while (n--) {
        u8arr[n] = bstr.charCodeAt(n);
      }
      const blob = new Blob([u8arr], { type: mime });
      const url = URL.createObjectURL(blob);
      setPdfBlobUrl(url);

      return () => {
        URL.revokeObjectURL(url);
      };
    } catch (err) {
      console.error('Error generating blob URL for PDF:', err);
      setPdfBlobUrl(null);
    }
  }, [activeFile?.id, activeFile?.dataUrl]);

  const isProcessFindo = (() => {
    if (!processo) return false;
    const isRevisaoAtiva = !!processo.revisaoAtiva;
    if (isRevisaoAtiva) {
      return (!!processo.revisaoCsmjDelibera && !!processo.revisaoComunicacaoArguido) || !!processo.revisaoArquivada;
    }
    return !!processo.comunicacaoArguido || !!processo.arquivado;
  })();

  const getStatusBadge = () => {
    if (isProcessFindo) {
      return {
        text: 'Processo Findo',
        classes: 'bg-slate-100 text-slate-800 border-slate-300 shadow-xs font-black'
      };
    }
    if (processo.arquivado) {
      return {
        text: 'Arquivado',
        classes: 'bg-red-50 text-red-700 border-red-200'
      };
    }
    if (processo.iniciarInstrucao) {
      return {
        text: 'Instrução Iniciada',
        classes: 'bg-green-50 text-green-700 border-green-200 shadow-sm'
      };
    }
    if (processo.status === 'draft') {
      return {
        text: 'Processo Pendente',
        classes: 'bg-amber-50 text-amber-700 border-amber-200'
      };
    }
    return {
      text: 'Completo / Pendente',
      classes: 'bg-indigo-50 text-indigo-700 border-indigo-200'
    };
  };

  const badge = getStatusBadge();

  // Helper to trigger download of cached base64 file
  const handleDownloadFile = (anexo: AnexoMeta) => {
    try {
      const link = document.createElement('a');
      link.href = anexo.dataUrl;
      link.download = anexo.name;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error('Error downloading file:', err);
    }
  };

  // Helper to format file size
  const formatBytes = (bytes: number, decimals = 2) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  interface SubPartItem {
    title: string;
    description?: string;
    completed: boolean;
    active: boolean;
    key: string;
    attachments?: AnexoMeta[];
    actions?: { label: string; stepNumber: number; subStep?: number; isReview?: boolean }[];
    subParts?: SubPartItem[];
  }

  // Build the timeline nodes based on process config
  const nodes: {
    title: string;
    description?: string;
    completed: boolean;
    active: boolean;
    key: string;
    attachments?: AnexoMeta[];
    actions?: { label: string; stepNumber: number; subStep?: number; isReview?: boolean }[];
    subParts?: SubPartItem[];
  }[] = [];

  // Step 1: Fact identification
  nodes.push({
    title: `Conhecimento dos Factos - ${processo.tipoFacto || 'Identificado'}`,
    description: processo.detalheFacto ? `Detalhe: ${processo.detalheFacto}` : 'Factos identificados pelo utilizador.',
    completed: true,
    active: false,
    key: 'step1',
    attachments: processo.anexos['step1'] || [],
    actions: [
      { label: '✏️ Rever Dados do Arguido', stepNumber: 1, isReview: true },
      { label: '✏️ Rever Via de Conhecimento e Factos', stepNumber: 2, isReview: true }
    ]
  });

  const isMediocreFlow = processo.tipoFacto === 'Inspeção judicial' && (
    processo.detalheFacto === 'Classificação final de medíocre' ||
    (processo.detalheFacto && (processo.detalheFacto.includes('Medíocre') || processo.detalheFacto.includes('medíocre')))
  );

  if (isMediocreFlow) {
    // Custom mediocre flow
    const m1 = processo.mediocreFases?.m1 || false;
    const m2 = processo.mediocreFases?.m2 || false;
    const m3 = processo.mediocreFases?.m3 || false;
    const m4 = processo.mediocreFases?.m4 || false;
    const m5 = processo.mediocreFases?.m5 || false;
    const m6 = processo.mediocreFases?.m6 || false;
    const m7 = processo.mediocreFases?.m7 || false;
    const m8 = processo.mediocreFases?.m8 || false;
    const m9 = processo.mediocreFases?.m9 || false;
    const m10 = processo.mediocreFases?.m10 || false;
    const m11 = processo.mediocreFases?.m11 || false;

    // Node 1: Comunicações de Proposta de Inquérito
    nodes.push({
      title: 'Fase I: Comunicações e Proposta de Inquérito',
      description: 'Tramitação de reporte inicial e proposta plenária para decidir a instauração de inquérito.',
      completed: m1 && m2 && m3 && m4,
      active: !m1 || !m2 || !m3 || !m4,
      key: 'mediocre_fase1',
      subParts: [
        {
          title: 'Relatório remetido ao Diretor dos Serviços Centrais de Acção Inspectiva',
          description: 'Envio do relatório de avaliação com nota medíocre.',
          completed: m1,
          active: !m1,
          key: 'm1',
          attachments: processo.anexos['m1'] || [],
          actions: [{ label: m1 ? '✏️ Rever' : '⚡ Registar', stepNumber: 3, subStep: 1 }]
        },
        {
          title: 'Envia ao Inspector-Geral',
          description: 'Comunicação do relatório ao Inspetor-Geral.',
          completed: m2,
          active: m1 && !m2,
          key: 'm2',
          attachments: processo.anexos['m2'] || [],
          actions: [{ label: m2 ? '✏️ Rever' : '⚡ Registar', stepNumber: 3, subStep: 1 }]
        },
        {
          title: 'Remessa para o CSMJ',
          description: 'Envio formal do expediente ao Conselho.',
          completed: m3,
          active: m2 && !m3,
          key: 'm3',
          attachments: processo.anexos['m3'] || [],
          actions: [{ label: m3 ? '✏️ Rever' : '⚡ Registar', stepNumber: 3, subStep: 1 }]
        },
        {
          title: 'Presidente convoca Plenário/Comissão Permanente para decidir a instauração de um inquérito',
          description: 'Agendamento oficial da sessão plenária deliberativa.',
          completed: m4,
          active: m3 && !m4,
          key: 'm4',
          attachments: processo.anexos['m4'] || [],
          actions: [{ label: m4 ? '✏️ Rever' : '⚡ Registar', stepNumber: 3, subStep: 1 }]
        }
      ]
    });

    // Node 2: Decisão de Instauração de Inquérito
    const decInquerito = processo.decisaoInquerito;
    nodes.push({
      title: 'Deliberação: Instauração de Inquérito',
      description: decInquerito === 'sim'
        ? 'Decidido: Instauração de inquérito para apurar factos.'
        : decInquerito === 'nao'
        ? 'Decidido: Não instauração de inquérito. O processo será arquivado.'
        : 'Deliberação plenária pendente.',
      completed: decInquerito !== null,
      active: (m1 && m2 && m3 && m4) && decInquerito === null,
      key: 'decisao_inquerito',
      actions: [{ label: decInquerito !== null ? '✏️ Alterar Deliberação' : '⚡ Tomar Decisão', stepNumber: 3, subStep: 1 }]
    });

    if (decInquerito === 'sim' && !processo.arquivado) {
      // Node 3: Condução e Avaliação de Inquérito
      nodes.push({
        title: 'Fase II: Condução e Avaliação de Inquérito',
        description: 'Trâmites de instauração e proposta plenária para decisão de processo disciplinar.',
        completed: m5 && m6 && m7,
        active: decInquerito === 'sim' && !(m5 && m6 && m7),
        key: 'mediocre_fase2',
        subParts: [
          {
            title: 'Condução do inquérito',
            description: 'Execução das inquirições e elaboração do relatório do inquérito.',
            completed: m5,
            active: decInquerito === 'sim' && !m5,
            key: 'm5',
            attachments: processo.anexos['m5'] || [],
            actions: [{ label: m5 ? '✏️ Rever' : '⚡ Registar', stepNumber: 3, subStep: 1 }]
          },
          {
            title: 'Presidente do CSMJ toma conhecimento',
            description: 'Apresentação dos resultados ao Presidente.',
            completed: m6,
            active: m5 && !m6,
            key: 'm6',
            attachments: processo.anexos['m6'] || [],
            actions: [{ label: m6 ? '✏️ Rever' : '⚡ Registar', stepNumber: 3, subStep: 1 }]
          },
          {
            title: 'Presidente convoca Plenário/Comissão Permanente para decidir a instauração de um processo disciplinar',
            description: 'Convocatória oficial para avaliar indícios disciplinares.',
            completed: m7,
            active: m6 && !m7,
            key: 'm7',
            attachments: processo.anexos['m7'] || [],
            actions: [{ label: m7 ? '✏️ Rever' : '⚡ Registar', stepNumber: 3, subStep: 1 }]
          }
        ]
      });

      // Node 4: Decisão do Processo Disciplinar
      const decDisciplinar = processo.decisaoDisciplinar;
      nodes.push({
        title: 'Deliberação: Instauração de Processo Disciplinar',
        description: decDisciplinar === 'sim'
          ? 'Decidido: Instauração de processo disciplinar.'
          : decDisciplinar === 'nao'
          ? 'Decidido: Não instauração. O processo será arquivado.'
          : 'Deliberação plenária pendente.',
        completed: decDisciplinar !== null,
        active: (m5 && m6 && m7) && decDisciplinar === null,
        key: 'decisao_disciplinar',
        actions: [{ label: decDisciplinar !== null ? '✏️ Alterar Deliberação' : '⚡ Tomar Decisão', stepNumber: 3, subStep: 1 }]
      });

      if (decDisciplinar === 'sim' && !processo.arquivado) {
        // Node 5: Autuação e Início da Instrução
        nodes.push({
          title: 'Fase III: Autuação e Início da Instrução',
          description: 'Trâmites administrativos para nomeação de instrutor e constituição da instrução de provas.',
          completed: m8 && m9 && m10 && m11,
          active: decDisciplinar === 'sim' && !(m8 && m9 && m10 && m11),
          key: 'mediocre_fase3',
          subParts: [
            {
              title: 'Instauração de um processo disciplinar',
              description: 'Autuação do despacho disciplinar.',
              completed: m8,
              active: decDisciplinar === 'sim' && !m8,
              key: 'm8',
              attachments: processo.anexos['m8'] || [],
              actions: [{ label: m8 ? '✏️ Rever' : '⚡ Registar', stepNumber: 3, subStep: 1 }]
            },
            {
              title: 'Remetido para Departamento Legal para autuação',
              description: 'Envio formal à secretaria jurídica.',
              completed: m9,
              active: m8 && !m9,
              key: 'm9',
              attachments: processo.anexos['m9'] || [],
              actions: [{ label: m9 ? '✏️ Rever' : '⚡ Registar', stepNumber: 3, subStep: 1 }]
            },
            {
              title: 'Enviado para instrutor',
              description: 'Nomeação e distribuição física ao instrutor.',
              completed: m10,
              active: m9 && !m10,
              key: 'm10',
              attachments: processo.anexos['m10'] || [],
              actions: [{ label: m10 ? '✏️ Rever' : '⚡ Registar', stepNumber: 3, subStep: 1 }]
            },
            {
              title: 'Instrutor comunica ao CSMJ e ao arguido que recebeu o processo - Inicio da instrução',
              description: 'Comunicação oficial e abertura da fase de inquirições.',
              completed: m11,
              active: m10 && !m11,
              key: 'm11',
              attachments: processo.anexos['m11'] || [],
              actions: [{ label: m11 ? '✏️ Rever' : '⚡ Registar', stepNumber: 3, subStep: 1 }]
            }
          ]
        });

        // Node 6: Diligências de Instrução (Standard)
        if (processo.iniciarInstrucao || m11) {
          const subPartsDiligencias: SubPartItem[] = [];

          // 1. Diligências do Instrutor
          subPartsDiligencias.push({
            title: 'Diligências da iniciativa do instrutor',
            description: processo.diligenciasInstrutor 
              ? 'Registo de diligências realizadas por iniciativa autónoma do instrutor.'
              : 'Fase de inquirições e diligências oficiais do instrutor autónomo.',
            completed: !!processo.diligenciasInstrutor,
            active: !processo.diligenciasInstrutor,
            key: 'dil_instrutor',
            attachments: processo.anexos['dil_instrutor'] || [],
            actions: [{ label: processo.diligenciasInstrutor ? '✏️ Alterar Diligências Instrutor' : '⚡ Registar Diligências Instrutor', stepNumber: 3, subStep: 3, isReview: !!processo.diligenciasInstrutor }]
          });

          // 2. Diligências Sugeridas pelo Arguido
          const dilArguidoChildren: SubPartItem[] = [];

          if (processo.diligenciasArguido) {
            // Aceites pelo instrutor
            dilArguidoChildren.push({
              title: 'Aceites pelo instrutor',
              description: processo.diligenciasAceites 
                ? 'Diligências da defesa aceites pelo instrutor e integradas na instrução.'
                : 'Verificação das propostas de diligências aceites pelo instrutor.',
              completed: !!processo.diligenciasAceites,
              active: !processo.diligenciasAceites,
              key: 'dil_aceites',
              attachments: processo.anexos['dil_aceites'] || [],
              actions: [{ label: '✏️ Gerir Pronúncia d/ Instrutor', stepNumber: 3, subStep: 3, isReview: true }]
            });

            // Não aceites pelo instrutor
            const naoAceitesChildren: SubPartItem[] = [];

            if (processo.diligenciasNaoAceites) {
              if (processo.recursoArguidoChoice === 'nao_recorreu') {
                naoAceitesChildren.push({
                  title: 'Não recorreu',
                  description: 'O arguido conformou-se com o indeferimento das diligências propostas.',
                  completed: true,
                  active: false,
                  key: 'recurso_nao_recorreu'
                });
              } else if (processo.recursoArguidoChoice === 'recorreu') {
                const recursoChildren: SubPartItem[] = [];

                recursoChildren.push({
                  title: 'Recurso',
                  description: processo.recursoDecisaoInstrutor 
                    ? 'Arguido interpôs formalmente recurso da decisão de indeferimento de diligências.'
                    : 'Pendente de interposição or juntada de recurso da decisão pelo arguido.',
                  completed: !!processo.recursoDecisaoInstrutor,
                  active: !processo.recursoDecisaoInstrutor,
                  key: 'recurso_decisao',
                  attachments: processo.anexos['recurso_decisao'] || [],
                  actions: [{ label: '✏️ Rever Recurso do Arguido', stepNumber: 3, subStep: 3, isReview: true }]
                });

                recursoChildren.push({
                  title: 'Decisão do recurso',
                  description: processo.decisaoRecurso 
                    ? 'Decisão oficial do órgão de recurso sobre a admissão das diligências.'
                    : 'Aguardando decisão colegial do provimento ou não provimento do recurso.',
                  completed: !!processo.decisaoRecurso,
                  active: processo.recursoDecisaoInstrutor && !processo.decisaoRecurso,
                  key: 'decisao_recurso',
                  attachments: processo.anexos['decisao_recurso'] || [],
                  actions: [{ label: '✏️ Rever Decisão do Recurso', stepNumber: 3, subStep: 3, isReview: true }]
                });

                naoAceitesChildren.push({
                  title: 'Recorreu',
                  description: 'Interposição de recurso da decisão de indeferimento.',
                  completed: !!(processo.recursoDecisaoInstrutor && processo.decisaoRecurso),
                  active: !(processo.recursoDecisaoInstrutor && processo.decisaoRecurso),
                  key: 'recurso_recorreu',
                  subParts: recursoChildren
                });
              }
            }

            dilArguidoChildren.push({
              title: 'Não aceites pelo instrutor',
              description: processo.diligenciasNaoAceites 
                ? 'Diligências da defesa indeferidas pelo instrutor por improcedência ou irrelevância.'
                : 'Verificação das propostas de diligências não aceites pelo instrutor.',
              completed: !!processo.diligenciasNaoAceites,
              active: !processo.diligenciasNaoAceites,
              key: 'dil_nao_aceites',
              attachments: processo.anexos['dil_nao_aceites'] || [],
              actions: [{ label: '✏️ Gerir Pronúncia d/ Instrutor', stepNumber: 3, subStep: 3, isReview: true }],
              subParts: naoAceitesChildren.length > 0 ? naoAceitesChildren : undefined
            });

            if (processo.decisaoRecurso === 'procedente') {
              dilArguidoChildren.push({
                title: 'Determinadas pela decisão do recurso',
                description: processo.diligenciasDeterminadasRecurso
                  ? 'Diligências determinadas pela decisão do recurso e integradas na instrução.'
                  : 'Verificação das diligências a realizar conforme decisão do recurso.',
                completed: !!processo.diligenciasDeterminadasRecurso,
                active: !processo.diligenciasDeterminadasRecurso,
                key: 'dil_determinadas_recurso',
                attachments: processo.anexos['dil_determinadas_recurso'] || [],
                actions: [{ label: '✏️ Gerir Pronúncia d/ Instrutor', stepNumber: 3, subStep: 3, isReview: true }]
              });
            }
          }

          subPartsDiligencias.push({
            title: 'Diligências sugeridas pelo arguido',
            description: processo.diligenciasArguido 
              ? 'Registada a intenção e propostas de diligências do arguido.'
              : 'Defesa e junção de provas instruídas diretamente pelo arguido.',
            completed: !!processo.diligenciasArguido,
            active: !processo.diligenciasArguido,
            key: 'dil_arguido',
            attachments: processo.anexos['dil_arguido'] || [],
            actions: [{ label: processo.diligenciasArguido ? '✏️ Alterar Diligências Arguido' : '⚡ Registar Diligências Arguido', stepNumber: 3, subStep: 3, isReview: !!processo.diligenciasArguido }],
            subParts: dilArguidoChildren.length > 0 ? dilArguidoChildren : undefined
          });

          nodes.push({
            title: 'Diligências de Instrução',
            description: 'Registo e acompanhamento das diligências na recolha de provas.',
            completed: !!(processo.diligenciasInstrutor || processo.diligenciasArguido),
            active: true,
            key: 'diligencias_fase',
            subParts: subPartsDiligencias
          });
        }
      }
    }
  } else if (processo.tipoFacto === 'Inspeção judicial' && processo.detalheFacto === 'Inspetor judicial deteta ou lhe é comunicado') {
    // Inspection flow
    const f1 = processo.inspecaoFases?.f1 || false;
    const f2 = processo.inspecaoFases?.f2 || false;
    const f2_1 = processo.inspecaoFases?.f2_1 || false;
    const f3 = processo.inspecaoFases?.f3 || false;

    nodes.push({
      title: 'Comunicações e Convocação Plenária',
      description: 'Tramitação obrigatória de reporte interno e preparação de reunião plenária para deliberação do CSMJ.',
      completed: f1 && f2 && f2_1 && f3,
      active: !f1 || !f2 || !f2_1 || !f3,
      key: 'preliminares_inspecao',
      subParts: [
        {
          title: '1. Comunicação do Inspetor ao Inspetor-Geral',
          description: 'O relator da inspection reporta as anomalias detetadas internamente.',
          completed: f1,
          active: !f1,
          key: 'f1',
          attachments: processo.anexos['f1'] || [],
          actions: f1 
            ? [{ label: '✏️ Rever Comunicação', stepNumber: 3, subStep: 1, isReview: true }]
            : [{ label: '⚡ Anexar e Tramitar Comunicação', stepNumber: 3, subStep: 1 }]
        },
        {
          title: '2. Comunicação ao Presidente do CSMJ',
          description: 'Apresentação formal da ocorrência pela Inspeção-Geral ao Presidente do Conselho.',
          completed: f2,
          active: f1 && !f2,
          key: 'f2',
          attachments: processo.anexos['f2'] || [],
          actions: f2
            ? [{ label: '✏️ Rever Ofício CSMJ', stepNumber: 3, subStep: 1, isReview: true }]
            : f1 
            ? [{ label: '⚡ Registar e Anexar Ofício CSMJ', stepNumber: 3, subStep: 1 }]
            : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 1, isReview: true }]
        },
        {
          title: '3. Presidente do CSMJ toma conhecimento',
          description: 'Tomada de conhecimento formal pelo Presidente do CSMJ.',
          completed: f2_1,
          active: f2 && !f2_1,
          key: 'f2_1',
          attachments: processo.anexos['f2_1'] || [],
          actions: f2_1
            ? [{ label: '✏️ Rever Conhecimento', stepNumber: 3, subStep: 1, isReview: true }]
            : f2 
            ? [{ label: '⚡ Registar Tomada de Conhecimento', stepNumber: 3, subStep: 1 }]
            : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 1, isReview: true }]
        },
        {
          title: '4. Convocatória do Plenário / CP',
          description: 'Convocação oficial do Plenário ou Comissão Permanente para deliberação disciplinar.',
          completed: f3,
          active: f2_1 && !f3,
          key: 'f3',
          attachments: processo.anexos['f3'] || [],
          actions: f3
            ? [{ label: '✏️ Rever Detalhes do Plenário', stepNumber: 3, subStep: 1, isReview: true }]
            : f2_1
            ? [{ label: '⚡ Concluir Convocatória do Plenário', stepNumber: 3, subStep: 1 }]
            : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 1, isReview: true }]
        }
      ]
    });

    // Decision
    const decInspecao = processo.decisaoInspecao;
    const decSim = decInspecao === 'sim';
    const decNao = decInspecao === 'nao';

    nodes.push({
      title: 'Decisão do Conselho Superior da Magistratura',
      description: decSim 
        ? 'Decidido: Instauração de processo disciplinar.' 
        : decNao 
        ? 'Decidido: Arquivamento imediato do processo.' 
        : 'Deliberação pendente.',
      completed: decInspecao !== null,
      active: f3 && decInspecao === null,
      key: 'decision_inspecao',
      actions: decInspecao !== null
        ? [{ label: '✏️ Alterar Decisão / Medidas', stepNumber: 3, subStep: 1, isReview: true }]
        : f3
        ? [{ label: '⚡ Tomar Decisão de Instauração', stepNumber: 3, subStep: 1 }]
        : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 1, isReview: true }]
    });

    if (decSim && !processo.arquivado) {
      const f4 = processo.inspecaoFases?.f4 || false;
      const i1 = processo.instrucaoFases?.i1 || false;
      const i2 = processo.instrucaoFases?.i2 || false;
      const i3 = processo.instrucaoFases?.i3 || false;

      nodes.push({
        title: 'Fase Pré-Instrutória (Envio & Autuação)',
        description: 'Distribuição administrativa do processo ao Departamento Legal e nomeação do Instrutor.',
        completed: f4 && i1 && i2 && i3,
        active: decSim && !(f4 && i1 && i2 && i3),
        key: 'pre_instrucao',
        actions: (f4 && i1 && i2 && i3 && !processo.iniciarInstrucao)
          ? [{ label: '⚡ Iniciar Instrução de Provas', stepNumber: 3, subStep: 2 }]
          : undefined,
        subParts: [
          {
            title: '1. Instauração de um processo disciplinar',
            description: 'Registo de instauração oficial do processo disciplinar.',
            completed: f4,
            active: decSim && !f4,
            key: 'f4',
            attachments: processo.anexos['f4'] || [],
            actions: f4
              ? [{ label: '✏️ Rever Instauração', stepNumber: 3, subStep: 2, isReview: true }]
              : decSim
              ? [{ label: '⚡ Registar Instauração', stepNumber: 3, subStep: 2 }]
              : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 2, isReview: true }]
          },
          {
            title: '2. Remessa ao Departamento Legal para autuação',
            description: 'Registo e autuação formal nos serviços centrais.',
            completed: i1,
            active: f4 && !i1,
            key: 'i1',
            attachments: processo.anexos['i1'] || [],
            actions: i1
              ? [{ label: '✏️ Rever Autuação', stepNumber: 3, subStep: 2, isReview: true }]
              : f4 
              ? [{ label: '⚡ Concluir Autuação de Notificas', stepNumber: 3, subStep: 2 }]
              : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 2, isReview: true }]
          },
          {
            title: '3. Envio do processo para o Instrutor designado',
            description: 'Nomeação oficial e envio de credenciais investigativas ao Instrutor.',
            completed: i2,
            active: i1 && !i2,
            key: 'i2',
            attachments: processo.anexos['i2'] || [],
            actions: i2
              ? [{ label: '✏️ Rever Nota de Envio', stepNumber: 3, subStep: 2, isReview: true }]
              : i1 
              ? [{ label: '⚡ Enviar para o Instrutor designado', stepNumber: 3, subStep: 2 }]
              : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 2, isReview: true }]
          },
          {
            title: '4. Notificação do Instrutor de início de instrução',
            description: 'O Instrutor notifica oficialmente o CSMJ e o arguido da receção do processo.',
            completed: i3,
            active: i2 && !i3,
            key: 'i3',
            attachments: processo.anexos['i3'] || [],
            actions: i3
              ? [{ label: '✏️ Rever Notificação d/ Receção', stepNumber: 3, subStep: 2, isReview: true }]
              : i2 
              ? [{ label: '⚡ Notificar Receção f/ Instrução', stepNumber: 3, subStep: 2 }]
              : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 2, isReview: true }]
          }
        ]
      });

      if (processo.iniciarInstrucao) {
        const subPartsDiligencias: SubPartItem[] = [];

        // 1. Diligências do Instrutor
        subPartsDiligencias.push({
          title: 'Diligências da iniciativa do instrutor',
          description: processo.diligenciasInstrutor 
            ? 'Registo de diligências realizadas por iniciativa autónoma do instrutor.'
            : 'Fase de inquirições e diligências oficiais do instrutor autónomo.',
          completed: !!processo.diligenciasInstrutor,
          active: !processo.diligenciasInstrutor,
          key: 'dil_instrutor',
          attachments: processo.anexos['dil_instrutor'] || [],
          actions: [{ label: processo.diligenciasInstrutor ? '✏️ Alterar Diligências Instrutor' : '⚡ Registar Diligências Instrutor', stepNumber: 3, subStep: 3, isReview: !!processo.diligenciasInstrutor }]
        });

        // 2. Diligências Sugeridas pelo Arguido
        const dilArguidoChildren: SubPartItem[] = [];

        if (processo.diligenciasArguido) {
          // Aceites pelo instrutor
          dilArguidoChildren.push({
            title: 'Aceites pelo instrutor',
            description: processo.diligenciasAceites 
              ? 'Diligências da defesa aceites pelo instrutor e integradas na instrução.'
              : 'Verificação das propostas de diligências aceites pelo instrutor.',
            completed: !!processo.diligenciasAceites,
            active: !processo.diligenciasAceites,
            key: 'dil_aceites',
            attachments: processo.anexos['dil_aceites'] || [],
            actions: [{ label: '✏️ Gerir Pronúncia d/ Instrutor', stepNumber: 3, subStep: 3, isReview: true }]
          });

          // Não aceites pelo instrutor
          const naoAceitesChildren: SubPartItem[] = [];

          if (processo.diligenciasNaoAceites) {
            if (processo.recursoArguidoChoice === 'nao_recorreu') {
              naoAceitesChildren.push({
                title: 'Não recorreu',
                description: 'O arguido conformou-se com o indeferimento das diligências propostas.',
                completed: true,
                active: false,
                key: 'recurso_nao_recorreu'
              });
            } else if (processo.recursoArguidoChoice === 'recorreu') {
              const recursoChildren: SubPartItem[] = [];

              recursoChildren.push({
                title: 'Recurso',
                description: processo.recursoDecisaoInstrutor 
                  ? 'Arguido interpôs formalmente recurso da decisão de indeferimento de diligências.'
                  : 'Pendente de interposição or juntada de recurso da decisão pelo arguido.',
                completed: !!processo.recursoDecisaoInstrutor,
                active: !processo.recursoDecisaoInstrutor,
                key: 'recurso_decisao',
                attachments: processo.anexos['recurso_decisao'] || [],
                actions: [{ label: '✏️ Rever Recurso do Arguido', stepNumber: 3, subStep: 3, isReview: true }]
              });

              recursoChildren.push({
                title: 'Decisão do recurso',
                description: processo.decisaoRecurso 
                  ? 'Decisão oficial do órgão de recurso sobre a admissão das diligências.'
                  : 'Aguardando decisão colegial do provimento ou não provimento do recurso.',
                completed: !!processo.decisaoRecurso,
                active: processo.recursoDecisaoInstrutor && !processo.decisaoRecurso,
                key: 'decisao_recurso',
                attachments: processo.anexos['decisao_recurso'] || [],
                actions: [{ label: '✏️ Rever Decisão do Recurso', stepNumber: 3, subStep: 3, isReview: true }]
              });

              naoAceitesChildren.push({
                title: 'Recorreu',
                description: 'Interposição de recurso da decisão de indeferimento.',
                completed: !!(processo.recursoDecisaoInstrutor && processo.decisaoRecurso),
                active: !(processo.recursoDecisaoInstrutor && processo.decisaoRecurso),
                key: 'recurso_recorreu',
                subParts: recursoChildren
              });
            }
          }

          dilArguidoChildren.push({
            title: 'Não aceites pelo instrutor',
            description: processo.diligenciasNaoAceites 
              ? 'Diligências da defesa indeferidas pelo instrutor por improcedência ou irrelevância.'
              : 'Verificação das propostas de diligências não aceites pelo instrutor.',
            completed: !!processo.diligenciasNaoAceites,
            active: !processo.diligenciasNaoAceites,
            key: 'dil_nao_aceites',
            attachments: processo.anexos['dil_nao_aceites'] || [],
            actions: [{ label: '✏️ Gerir Pronúncia d/ Instrutor', stepNumber: 3, subStep: 3, isReview: true }],
            subParts: naoAceitesChildren.length > 0 ? naoAceitesChildren : undefined
          });

          // Determinadas pela decisão do recurso
          if (processo.decisaoRecurso === 'procedente') {
            dilArguidoChildren.push({
              title: 'Determinadas pela decisão do recurso',
              description: processo.diligenciasDeterminadasRecurso
                ? 'Diligências determinadas pela decisão do recurso e integradas na instrução.'
                : 'Verificação das diligências a realizar conforme decisão do recurso.',
              completed: !!processo.diligenciasDeterminadasRecurso,
              active: !processo.diligenciasDeterminadasRecurso,
              key: 'dil_determinadas_recurso',
              attachments: processo.anexos['dil_determinadas_recurso'] || [],
              actions: [{ label: '✏️ Gerir Pronúncia d/ Instrutor', stepNumber: 3, subStep: 3, isReview: true }]
            });
          }
        }

        subPartsDiligencias.push({
          title: 'Diligências sugeridas pelo arguido',
          description: processo.diligenciasArguido 
            ? 'Registada a intenção e propostas de diligências do arguido.'
            : 'Defesa e junção de provas instruídas diretamente pelo arguido.',
          completed: !!processo.diligenciasArguido,
          active: !processo.diligenciasArguido,
          key: 'dil_arguido',
          attachments: processo.anexos['dil_arguido'] || [],
          actions: [{ label: processo.diligenciasArguido ? '✏️ Alterar Diligências Arguido' : '⚡ Registar Diligências Arguido', stepNumber: 3, subStep: 3, isReview: !!processo.diligenciasArguido }],
          subParts: dilArguidoChildren.length > 0 ? dilArguidoChildren : undefined
        });

        nodes.push({
          title: 'Diligências de Instrução',
          description: 'Registo e acompanhamento das diligências na recolha de provas.',
          completed: !!(processo.diligenciasInstrutor || processo.diligenciasArguido),
          active: true,
          key: 'diligencias_fase',
          subParts: subPartsDiligencias
        });
      }
    }
  } else if (processo.tipoFacto === 'Conhecimento direto do CSMJ') {
    // CSMJ direct flow
    const c1 = processo.csmjFases?.c1 || false;
    const c2 = processo.csmjFases?.c2 || false;

    nodes.push({
      title: 'Conhecimento e Convocação Plenária',
      description: 'Tomada de conhecimento do CSMJ e preparação de plenário.',
      completed: c1 && c2,
      active: !c1 || !c2,
      key: 'preliminares_csmj',
      subParts: [
        {
          title: '1. Presidente do CSMJ toma conhecimento',
          description: 'Registo formal de conhecimento pelo Presidente do CSMJ.',
          completed: c1,
          active: !c1,
          key: 'c1',
          attachments: processo.anexos['c1'] || [],
          actions: c1 
            ? [{ label: '✏️ Rever Conhecimento', stepNumber: 3, subStep: 1, isReview: true }]
            : [{ label: '⚡ Registar Conhecimento', stepNumber: 3, subStep: 1 }]
        },
        {
          title: '2. Presidente convoca Plenário/Comissão Permanente',
          description: 'Convocação formal do Plenário ou Comissão Permanente para decidir instauração.',
          completed: c2,
          active: c1 && !c2,
          key: 'c2',
          attachments: processo.anexos['c2'] || [],
          actions: c2
            ? [{ label: '✏️ Rever Convocatória', stepNumber: 3, subStep: 1, isReview: true }]
            : c1 
            ? [{ label: '⚡ Registar Convocatória', stepNumber: 3, subStep: 1 }]
            : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 1, isReview: true }]
        }
      ]
    });

    const decCsmj = processo.decisaoCsmj;
    const decSim = decCsmj === 'sim';
    const decNao = decCsmj === 'nao';

    nodes.push({
      title: 'Decisão do Conselho Superior da Magistratura',
      description: decSim 
        ? 'Decidido: Instauração de processo disciplinar.' 
        : decNao 
        ? 'Decidido: Não instauração e arquivamento imediato do processo.' 
        : 'Deliberação pendente.',
      completed: decCsmj !== null,
      active: c2 && decCsmj === null,
      key: 'decision_csmj_direct',
      actions: decCsmj !== null
        ? [{ label: '✏️ Alterar Decisão / Medidas', stepNumber: 3, subStep: 1, isReview: true }]
        : c2
        ? [{ label: '⚡ Tomar Decisão de Instauração', stepNumber: 3, subStep: 1 }]
        : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 1, isReview: true }]
    });

    if (decSim && !processo.arquivado) {
      const c3 = processo.csmjFases?.c3 || false;
      const i1 = processo.instrucaoFases?.i1 || false;
      const i2 = processo.instrucaoFases?.i2 || false;
      const i3 = processo.instrucaoFases?.i3 || false;

      nodes.push({
        title: 'Fase Pré-Instrutória (Envio & Autuação)',
        description: 'Distribuição administrativa do processo ao Departamento Legal e nomeação do Instrutor.',
        completed: c3 && i1 && i2 && i3,
        active: decSim && !(c3 && i1 && i2 && i3),
        key: 'pre_instrucao_csmj',
        actions: (c3 && i1 && i2 && i3 && !processo.iniciarInstrucao)
          ? [{ label: '⚡ Iniciar Instrução de Provas', stepNumber: 3, subStep: 2 }]
          : undefined,
        subParts: [
          {
            title: '1. Instauração de um processo disciplinar',
            description: 'Registo de instauração oficial do processo disciplinar.',
            completed: c3,
            active: decSim && !c3,
            key: 'c3',
            attachments: processo.anexos['c3'] || [],
            actions: c3
              ? [{ label: '✏️ Rever Instauração', stepNumber: 3, subStep: 2, isReview: true }]
              : decSim
              ? [{ label: '⚡ Registar Instauração', stepNumber: 3, subStep: 2 }]
              : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 2, isReview: true }]
          },
          {
            title: '2. Remessa ao Departamento Legal para autuação',
            description: 'Registo e autuação formal nos serviços centrais.',
            completed: i1,
            active: c3 && !i1,
            key: 'i1',
            attachments: processo.anexos['i1'] || [],
            actions: i1
              ? [{ label: '✏️ Rever Autuação', stepNumber: 3, subStep: 2, isReview: true }]
              : c3 
              ? [{ label: '⚡ Concluir Autuação de Notificas', stepNumber: 3, subStep: 2 }]
              : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 2, isReview: true }]
          },
          {
            title: '3. Envio do processo para o Instrutor designado',
            description: 'Nomeação oficial e envio de credenciais investigativas ao Instrutor.',
            completed: i2,
            active: i1 && !i2,
            key: 'i2',
            attachments: processo.anexos['i2'] || [],
            actions: i2
              ? [{ label: '✏️ Rever Nota de Envio', stepNumber: 3, subStep: 2, isReview: true }]
              : i1 
              ? [{ label: '⚡ Enviar para o Instrutor designado', stepNumber: 3, subStep: 2 }]
              : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 2, isReview: true }]
          },
          {
            title: '4. Notificação do Instrutor de início de instrução',
            description: 'O Instrutor notifica oficialmente o CSMJ e o arguido da receção do processo.',
            completed: i3,
            active: i2 && !i3,
            key: 'i3',
            attachments: processo.anexos['i3'] || [],
            actions: i3
              ? [{ label: '✏️ Rever Notificação d/ Receção', stepNumber: 3, subStep: 2, isReview: true }]
              : i2 
              ? [{ label: '⚡ Notificar Receção f/ Instrução', stepNumber: 3, subStep: 2 }]
              : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 2, isReview: true }]
          }
        ]
      });

      if (processo.iniciarInstrucao) {
        const subPartsDiligencias: SubPartItem[] = [];

        // 1. Diligências do Instrutor
        subPartsDiligencias.push({
          title: 'Diligências da iniciativa do instrutor',
          description: processo.diligenciasInstrutor 
            ? 'Registo de diligências realizadas por iniciativa autónoma do instrutor.'
            : 'Fase de inquirições e diligências oficiais do instrutor autónomo.',
          completed: !!processo.diligenciasInstrutor,
          active: !processo.diligenciasInstrutor,
          key: 'dil_instrutor',
          attachments: processo.anexos['dil_instrutor'] || [],
          actions: [{ label: processo.diligenciasInstrutor ? '✏️ Alterar Diligências Instrutor' : '⚡ Registar Diligências Instrutor', stepNumber: 3, subStep: 3, isReview: !!processo.diligenciasInstrutor }]
        });

        // 2. Diligências Sugeridas pelo Arguido
        const dilArguidoChildren: SubPartItem[] = [];

        if (processo.diligenciasArguido) {
          // Aceites pelo instrutor
          dilArguidoChildren.push({
            title: 'Aceites pelo instrutor',
            description: processo.diligenciasAceites 
              ? 'Diligências da defesa aceites pelo instrutor e integradas na instrução.'
              : 'Verificação das propostas de diligências aceites pelo instrutor.',
            completed: !!processo.diligenciasAceites,
            active: !processo.diligenciasAceites,
            key: 'dil_aceites',
            attachments: processo.anexos['dil_aceites'] || [],
            actions: [{ label: '✏️ Gerir Pronúncia d/ Instrutor', stepNumber: 3, subStep: 3, isReview: true }]
          });

          // Não aceites pelo instrutor
          const naoAceitesChildren: SubPartItem[] = [];

          if (processo.diligenciasNaoAceites) {
            if (processo.recursoArguidoChoice === 'nao_recorreu') {
              naoAceitesChildren.push({
                title: 'Não recorreu',
                description: 'O arguido conformou-se com o indeferimento das diligências propostas.',
                completed: true,
                active: false,
                key: 'nao_recorreu',
                actions: [{ label: '✏️ Rever Decisão s/ Recurso', stepNumber: 3, subStep: 3, isReview: true }]
              });
            } else if (processo.recursoArguidoChoice === 'recorreu') {
              naoAceitesChildren.push({
                title: 'Recorreu do indeferimento',
                description: 'O arguido apresentou recurso do indeferimento das diligências.',
                completed: !!processo.recursoDecisaoInstrutor,
                active: !processo.recursoDecisaoInstrutor,
                key: 'recorreu',
                attachments: processo.anexos['recurso_argu'] || [],
                actions: [{ label: processo.recursoDecisaoInstrutor ? '✏️ Alterar Decisão s/ Recurso' : '⚡ Registar Decisão s/ Recurso', stepNumber: 3, subStep: 3, isReview: !!processo.recursoDecisaoInstrutor }]
              });

              if (processo.recursoDecisaoInstrutor) {
                naoAceitesChildren.push({
                  title: 'Decisão do recurso',
                  description: processo.decisaoRecurso === 'procedente' 
                    ? 'Recurso provido: Diligências determinadas.' 
                    : processo.decisaoRecurso === 'improcedente' 
                    ? 'Recurso improvido: Indeferimento mantido.' 
                    : 'Apreciação de recurso pendente pelo CSMJ.',
                  completed: processo.decisaoRecurso !== null,
                  active: processo.decisaoRecurso === null,
                  key: 'decisao_recurso',
                  attachments: processo.anexos['decisao_recurso'] || [],
                  actions: [{ label: '✏️ Decidir Recurso s/ Diligências', stepNumber: 3, subStep: 3, isReview: true }]
                });
              }
            }
          }

          subPartsDiligencias.push({
            title: 'Diligências sugeridas pelo arguido',
            description: processo.diligenciasArguido 
              ? 'Registada a intenção e propostas de diligências do arguido.'
              : 'Defesa e junção de provas instruídas diretamente pelo arguido.',
            completed: !!processo.diligenciasArguido,
            active: !processo.diligenciasArguido,
            key: 'dil_arguido',
            attachments: processo.anexos['dil_arguido'] || [],
            actions: [{ label: processo.diligenciasArguido ? '✏️ Alterar Diligências Arguido' : '⚡ Registar Diligências Arguido', stepNumber: 3, subStep: 3, isReview: !!processo.diligenciasArguido }],
            subParts: dilArguidoChildren.length > 0 ? dilArguidoChildren : undefined
          });

          // Determinadas pela decisão do recurso
          if (processo.decisaoRecurso === 'procedente') {
            dilArguidoChildren.push({
              title: 'Determinadas pela decisão do recurso',
              description: processo.diligenciasDeterminadasRecurso
                ? 'Diligências determinadas pela decisão do recurso e integradas na instrução.'
                : 'Verificação das diligências a realizar conforme decisão do recurso.',
              completed: !!processo.diligenciasDeterminadasRecurso,
              active: !processo.diligenciasDeterminadasRecurso,
              key: 'dil_determinadas_recurso',
              attachments: processo.anexos['dil_determinadas_recurso'] || [],
              actions: [{ label: '✏️ Gerir Pronúncia d/ Instrutor', stepNumber: 3, subStep: 3, isReview: true }]
            });
          }
        }

        nodes.push({
          title: 'Diligências de Instrução',
          description: 'Registo e acompanhamento das diligências na recolha de provas.',
          completed: !!(processo.diligenciasInstrutor || processo.diligenciasArguido),
          active: true,
          key: 'diligencias_fase',
          subParts: subPartsDiligencias
        });
      }
    }
  } else if (processo.tipoFacto === 'Participação espontânea') {
    // Spontaneous participation flow
    const p1 = processo.participacaoFases?.p1 || false;
    const p2 = processo.participacaoFases?.p2 || false;
    const p3 = processo.participacaoFases?.p3 || false;
    const p4 = processo.participacaoFases?.p4 || false;
    const p5 = processo.participacaoFases?.p5 || false;

    nodes.push({
      title: `Admissão e Parecer Prévio (${processo.detalheFacto || 'Participação'})`,
      description: 'Registo, parecer e deliberação do Plenário.',
      completed: p1 && p2 && p3 && p4 && p5,
      active: !p1 || !p2 || !p3 || !p4 || !p5,
      key: 'preliminares_participacao',
      subParts: [
        {
          title: '1. Registo na Secretaria e remessa para Departamento Legal',
          description: 'Registo de entrada e encaminhamento legal.',
          completed: p1,
          active: !p1,
          key: 'p1',
          attachments: processo.anexos['p1'] || [],
          actions: p1 
            ? [{ label: '✏️ Rever Registo', stepNumber: 3, subStep: 1, isReview: true }]
            : [{ label: '⚡ Registar Entrada/Remessa', stepNumber: 3, subStep: 1 }]
        },
        {
          title: '2. Departamento Legal emite parecer',
          description: 'Emissão de parecer de admissibilidade legal.',
          completed: p2,
          active: p1 && !p2,
          key: 'p2',
          attachments: processo.anexos['p2'] || [],
          actions: p2
            ? [{ label: '✏️ Rever Parecer', stepNumber: 3, subStep: 1, isReview: true }]
            : p1 
            ? [{ label: '⚡ Registar Parecer', stepNumber: 3, subStep: 1 }]
            : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 1, isReview: true }]
        },
        {
          title: '3. Remessa para o Secretário-Geral',
          description: 'Envio do parecer e do expediente ao Secretário-Geral.',
          completed: p3,
          active: p2 && !p3,
          key: 'p3',
          attachments: processo.anexos['p3'] || [],
          actions: p3
            ? [{ label: '✏️ Rever Envio SG', stepNumber: 3, subStep: 1, isReview: true }]
            : p2 
            ? [{ label: '⚡ Enviar ao Secretário-Geral', stepNumber: 3, subStep: 1 }]
            : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 1, isReview: true }]
        },
        {
          title: '4. Presidente do CSMJ toma conhecimento',
          description: 'O Presidente do CSMJ toma conhecimento formal do parecer.',
          completed: p4,
          active: p3 && !p4,
          key: 'p4',
          attachments: processo.anexos['p4'] || [],
          actions: p4
            ? [{ label: '✏️ Rever Conhecimento Pres', stepNumber: 3, subStep: 1, isReview: true }]
            : p3 
            ? [{ label: '⚡ Tomar Conhecimento', stepNumber: 3, subStep: 1 }]
            : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 1, isReview: true }]
        },
        {
          title: '5. Presidente convoca Plenário/Comissão Permanente',
          description: 'Convocação para decidir a instauração de processo disciplinar.',
          completed: p5,
          active: p4 && !p5,
          key: 'p5',
          attachments: processo.anexos['p5'] || [],
          actions: p5
            ? [{ label: '✏️ Rever Convocatória', stepNumber: 3, subStep: 1, isReview: true }]
            : p4 
            ? [{ label: '⚡ Registar Convocatória', stepNumber: 3, subStep: 1 }]
            : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 1, isReview: true }]
        }
      ]
    });

    const decPart = processo.decisaoParticipacao;
    const decSim = decPart === 'sim';
    const decNao = decPart === 'nao';

    nodes.push({
      title: 'Decisão do Conselho Superior da Magistratura',
      description: decSim 
        ? 'Decidido: Instauração de processo disciplinar.' 
        : decNao 
        ? 'Decidido: Não instauração e arquivamento imediato do processo.' 
        : 'Deliberação plenária pendente.',
      completed: decPart !== null,
      active: p5 && decPart === null,
      key: 'decision_participacao',
      actions: decPart !== null
        ? [{ label: '✏️ Alterar Decisão / Medidas', stepNumber: 3, subStep: 1, isReview: true }]
        : p5
        ? [{ label: '⚡ Tomar Decisão de Instauração', stepNumber: 3, subStep: 1 }]
        : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 1, isReview: true }]
    });

    if (decSim && !processo.arquivado) {
      const p6 = processo.participacaoFases?.p6 || false;
      const i1 = processo.instrucaoFases?.i1 || false;
      const i2 = processo.instrucaoFases?.i2 || false;
      const i3 = processo.instrucaoFases?.i3 || false;

      nodes.push({
        title: 'Fase Pré-Instrutória (Envio & Autuação)',
        description: 'Distribuição administrativa do processo ao Departamento Legal e nomeação do Instrutor.',
        completed: p6 && i1 && i2 && i3,
        active: decSim && !(p6 && i1 && i2 && i3),
        key: 'pre_instrucao_participacao',
        actions: (p6 && i1 && i2 && i3 && !processo.iniciarInstrucao)
          ? [{ label: '⚡ Iniciar Instrução de Provas', stepNumber: 3, subStep: 2 }]
          : undefined,
        subParts: [
          {
            title: '1. Instauração de um processo disciplinar',
            description: 'Registo de instauração oficial do processo disciplinar.',
            completed: p6,
            active: decSim && !p6,
            key: 'p6',
            attachments: processo.anexos['p6'] || [],
            actions: p6
              ? [{ label: '✏️ Rever Instauração', stepNumber: 3, subStep: 2, isReview: true }]
              : decSim
              ? [{ label: '⚡ Registar Instauração', stepNumber: 3, subStep: 2 }]
              : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 2, isReview: true }]
          },
          {
            title: '2. Remessa ao Departamento Legal para autuação',
            description: 'Registo e autuação formal nos serviços centrais.',
            completed: i1,
            active: p6 && !i1,
            key: 'i1',
            attachments: processo.anexos['i1'] || [],
            actions: i1
              ? [{ label: '✏️ Rever Autuação', stepNumber: 3, subStep: 2, isReview: true }]
              : p6 
              ? [{ label: '⚡ Concluir Autuação de Notificas', stepNumber: 3, subStep: 2 }]
              : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 2, isReview: true }]
          },
          {
            title: '3. Envio do processo para o Instrutor designado',
            description: 'Nomeação oficial e envio de credenciais investigativas ao Instrutor.',
            completed: i2,
            active: i1 && !i2,
            key: 'i2',
            attachments: processo.anexos['i2'] || [],
            actions: i2
              ? [{ label: '✏️ Rever Nota de Envio', stepNumber: 3, subStep: 2, isReview: true }]
              : i1 
              ? [{ label: '⚡ Enviar para o Instrutor designado', stepNumber: 3, subStep: 2 }]
              : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 2, isReview: true }]
          },
          {
            title: '4. Notificação do Instrutor de início de instrução',
            description: 'O Instrutor notifica oficialmente o CSMJ e o arguido da receção do processo.',
            completed: i3,
            active: i2 && !i3,
            key: 'i3',
            attachments: processo.anexos['i3'] || [],
            actions: i3
              ? [{ label: '✏️ Rever Notificação d/ Receção', stepNumber: 3, subStep: 2, isReview: true }]
              : i2 
              ? [{ label: '⚡ Notificar Receção f/ Instrução', stepNumber: 3, subStep: 2 }]
              : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 2, isReview: true }]
          }
        ]
      });

      if (processo.iniciarInstrucao) {
        const subPartsDiligencias: SubPartItem[] = [];

        // 1. Diligências do Instrutor
        subPartsDiligencias.push({
          title: 'Diligências da iniciativa do instrutor',
          description: processo.diligenciasInstrutor 
            ? 'Registo de diligências realizadas por iniciativa autónoma do instrutor.'
            : 'Fase de inquirições e diligências oficiais do instrutor autónomo.',
          completed: !!processo.diligenciasInstrutor,
          active: !processo.diligenciasInstrutor,
          key: 'dil_instrutor',
          attachments: processo.anexos['dil_instrutor'] || [],
          actions: [{ label: processo.diligenciasInstrutor ? '✏️ Alterar Diligências Instrutor' : '⚡ Registar Diligências Instrutor', stepNumber: 3, subStep: 3, isReview: !!processo.diligenciasInstrutor }]
        });

        // 2. Diligências Sugeridas pelo Arguido
        const dilArguidoChildren: SubPartItem[] = [];

        if (processo.diligenciasArguido) {
          // Aceites pelo instrutor
          dilArguidoChildren.push({
            title: 'Aceites pelo instrutor',
            description: processo.diligenciasAceites 
              ? 'Diligências da defesa aceites pelo instrutor e integradas na instrução.'
              : 'Verificação das propostas de diligências aceites pelo instrutor.',
            completed: !!processo.diligenciasAceites,
            active: !processo.diligenciasAceites,
            key: 'dil_aceites',
            attachments: processo.anexos['dil_aceites'] || [],
            actions: [{ label: '✏️ Gerir Pronúncia d/ Instrutor', stepNumber: 3, subStep: 3, isReview: true }]
          });

          // Não aceites pelo instrutor
          const naoAceitesChildren: SubPartItem[] = [];

          if (processo.diligenciasNaoAceites) {
            if (processo.recursoArguidoChoice === 'nao_recorreu') {
              naoAceitesChildren.push({
                title: 'Não recorreu',
                description: 'O arguido conformou-se com o indeferimento das diligências propostas.',
                completed: true,
                active: false,
                key: 'nao_recorreu',
                actions: [{ label: '✏️ Rever Decisão s/ Recurso', stepNumber: 3, subStep: 3, isReview: true }]
              });
            } else if (processo.recursoArguidoChoice === 'recorreu') {
              naoAceitesChildren.push({
                title: 'Recorreu do indeferimento',
                description: 'O arguido apresentou recurso do indeferimento das diligências.',
                completed: !!processo.recursoDecisaoInstrutor,
                active: !processo.recursoDecisaoInstrutor,
                key: 'recorreu',
                attachments: processo.anexos['recurso_argu'] || [],
                actions: [{ label: processo.recursoDecisaoInstrutor ? '✏️ Alterar Decisão s/ Recurso' : '⚡ Registar Decisão s/ Recurso', stepNumber: 3, subStep: 3, isReview: !!processo.recursoDecisaoInstrutor }]
              });

              if (processo.recursoDecisaoInstrutor) {
                naoAceitesChildren.push({
                  title: 'Decisão do recurso',
                  description: processo.decisaoRecurso === 'procedente' 
                    ? 'Recurso provido: Diligências determinadas.' 
                    : processo.decisaoRecurso === 'improcedente' 
                    ? 'Recurso improvido: Indeferimento mantido.' 
                    : 'Apreciação de recurso pendente pelo CSMJ.',
                  completed: processo.decisaoRecurso !== null,
                  active: processo.decisaoRecurso === null,
                  key: 'decisao_recurso',
                  attachments: processo.anexos['decisao_recurso'] || [],
                  actions: [{ label: '✏️ Decidir Recurso s/ Diligências', stepNumber: 3, subStep: 3, isReview: true }]
                });
              }
            }
          }

          subPartsDiligencias.push({
            title: 'Diligências sugeridas pelo arguido',
            description: processo.diligenciasArguido 
              ? 'Registada a intenção e propostas de diligências do arguido.'
              : 'Defesa e junção de provas instruídas diretamente pelo arguido.',
            completed: !!processo.diligenciasArguido,
            active: !processo.diligenciasArguido,
            key: 'dil_arguido',
            attachments: processo.anexos['dil_arguido'] || [],
            actions: [{ label: processo.diligenciasArguido ? '✏️ Alterar Diligências Arguido' : '⚡ Registar Diligências Arguido', stepNumber: 3, subStep: 3, isReview: !!processo.diligenciasArguido }],
            subParts: dilArguidoChildren.length > 0 ? dilArguidoChildren : undefined
          });

          // Determinadas pela decisão do recurso
          if (processo.decisaoRecurso === 'procedente') {
            dilArguidoChildren.push({
              title: 'Determinadas pela decisão do recurso',
              description: processo.diligenciasDeterminadasRecurso
                ? 'Diligências determinadas pela decisão do recurso e integradas na instrução.'
                : 'Verificação das diligências a realizar conforme decisão do recurso.',
              completed: !!processo.diligenciasDeterminadasRecurso,
              active: !processo.diligenciasDeterminadasRecurso,
              key: 'dil_determinadas_recurso',
              attachments: processo.anexos['dil_determinadas_recurso'] || [],
              actions: [{ label: '✏️ Gerir Pronúncia d/ Instrutor', stepNumber: 3, subStep: 3, isReview: true }]
            });
          }
        }

        nodes.push({
          title: 'Diligências de Instrução',
          description: 'Registo e acompanhamento das diligências na recolha de provas.',
          completed: !!(processo.diligenciasInstrutor || processo.diligenciasArguido),
          active: true,
          key: 'diligencias_fase',
          subParts: subPartsDiligencias
        });
      }
    }
  } else {
    // Normal / CSMJ flow or medíocre
    const dec = processo.decisao;
    const decSim = dec === 'sim' || dec === 'instrucao';
    const decNao = dec === 'nao' || processo.arquivado;

    nodes.push({
      title: 'Decisão de Instauração de Processo Disciplinar',
      description: decSim 
        ? 'Decidido: Instauração de processo disciplinar.' 
        : decNao 
        ? 'Decidido: Arquivamento do processo.' 
        : 'Deliberação ou votação pendente pelo CSMJ.',
      completed: dec !== null || processo.arquivado,
      active: dec === null && !processo.arquivado,
      key: 'decision',
      actions: (dec !== null || processo.arquivado)
        ? [{ label: '✏️ Alterar Decisão de Instauração', stepNumber: 3, subStep: 1, isReview: true }]
        : [{ label: '⚡ Tomar Deliberação Oficial', stepNumber: 3, subStep: 1 }]
    });

    if (decSim && !processo.arquivado) {
      const i1 = processo.instrucaoFases?.i1 || false;
      const i2 = processo.instrucaoFases?.i2 || false;
      const i3 = processo.instrucaoFases?.i3 || false;

      nodes.push({
        title: 'Fase Pré-Instrutória (Autuação & Notificações)',
        description: 'Cumprimento de formalidades: autuação legal, envio para o instrutor e correspondente notificação.',
        completed: i1 && i2 && i3,
        active: decSim && !(i1 && i2 && i3),
        key: 'pre_instrucao',
        actions: (i1 && i2 && i3 && !processo.iniciarInstrucao)
          ? [{ label: '⚡ Iniciar Instrução Oficial', stepNumber: 3, subStep: 2 }]
          : undefined,
        subParts: [
          {
            title: '1. Remessa ao Departamento Legal para autuação',
            description: 'Autuação formal e numeração processual na secretaria legal.',
            completed: i1,
            active: decSim && !i1,
            key: 'i1',
            attachments: processo.anexos['i1'] || [],
            actions: i1
              ? [{ label: '✏️ Rever Autuação', stepNumber: 3, subStep: 2, isReview: true }]
              : decSim
              ? [{ label: '⚡ Concluir Autuação d/ Notificação', stepNumber: 3, subStep: 2 }]
              : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 2, isReview: true }]
          },
          {
            title: '2. Envio do processo para o Instrutor designado',
            description: 'Remessa das peças iniciais ao Instrutor nomeado na deliberação.',
            completed: i2,
            active: i1 && !i2,
            key: 'i2',
            attachments: processo.anexos['i2'] || [],
            actions: i2
              ? [{ label: '✏️ Rever Nota de Envio', stepNumber: 3, subStep: 2, isReview: true }]
              : i1
              ? [{ label: '⚡ Enviar para o Instrutor', stepNumber: 3, subStep: 2 }]
              : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 2, isReview: true }]
          },
          {
            title: '3. Notificação do Instrutor de início de instrução',
            description: 'Participação oficial do Instrutor ao Conselho e ao arguido de receção do pleito.',
            completed: i3,
            active: i2 && !i3,
            key: 'i3',
            attachments: processo.anexos['i3'] || [],
            actions: i3
              ? [{ label: '✏️ Rever Notificação Oficial', stepNumber: 3, subStep: 2, isReview: true }]
              : i2 
              ? [{ label: '⚡ Notificar Receção f/ Instrução', stepNumber: 3, subStep: 2 }]
              : [{ label: '✏️ Editar/Iniciar Fase', stepNumber: 3, subStep: 2, isReview: true }]
          }
        ]
      });

      if (processo.iniciarInstrucao) {
        const subPartsDiligencias: SubPartItem[] = [];

        // 1. Diligências do Instrutor
        subPartsDiligencias.push({
          title: 'Diligências da iniciativa do instrutor',
          description: processo.diligenciasInstrutor 
            ? 'Registo de diligências realizadas por iniciativa autónoma do instrutor.'
            : 'Fase de inquirições e diligências oficiais do instrutor autónomo.',
          completed: !!processo.diligenciasInstrutor,
          active: !processo.diligenciasInstrutor,
          key: 'dil_instrutor',
          attachments: processo.anexos['dil_instrutor'] || [],
          actions: [{ label: processo.diligenciasInstrutor ? '✏️ Alterar Diligências Instrutor' : '⚡ Registar Diligências Instrutor', stepNumber: 3, subStep: 3, isReview: !!processo.diligenciasInstrutor }]
        });

        // 2. Diligências Sugeridas pelo Arguido
        const dilArguidoChildren: SubPartItem[] = [];

        if (processo.diligenciasArguido) {
          // Aceites pelo instrutor
          dilArguidoChildren.push({
            title: 'Aceites pelo instrutor',
            description: processo.diligenciasAceites 
              ? 'Diligências da defesa aceites pelo instrutor e integradas na instrução.'
              : 'Verificação das propostas de diligências aceites pelo instrutor.',
            completed: !!processo.diligenciasAceites,
            active: !processo.diligenciasAceites,
            key: 'dil_aceites',
            attachments: processo.anexos['dil_aceites'] || [],
            actions: [{ label: '✏️ Gerir Pronúncia d/ Instrutor', stepNumber: 3, subStep: 3, isReview: true }]
          });

          // Não aceites pelo instrutor
          const naoAceitesChildren: SubPartItem[] = [];

          if (processo.diligenciasNaoAceites) {
            if (processo.recursoArguidoChoice === 'nao_recorreu') {
              naoAceitesChildren.push({
                title: 'Não recorreu',
                description: 'O arguido conformou-se com o indeferimento das diligências propostas.',
                completed: true,
                active: false,
                key: 'recurso_nao_recorreu'
              });
            } else if (processo.recursoArguidoChoice === 'recorreu') {
              const recursoChildren: SubPartItem[] = [];

              recursoChildren.push({
                title: 'Recurso',
                description: processo.recursoDecisaoInstrutor 
                  ? 'Arguido interpôs formalmente recurso da decisão de indeferimento de diligências.'
                  : 'Pendente de interposição ou juntada de recurso da decisão pelo arguido.',
                completed: !!processo.recursoDecisaoInstrutor,
                active: !processo.recursoDecisaoInstrutor,
                key: 'recurso_decisao',
                attachments: processo.anexos['recurso_decisao'] || [],
                actions: [{ label: '✏️ Rever Recurso do Arguido', stepNumber: 3, subStep: 3, isReview: true }]
              });

              recursoChildren.push({
                title: 'Decisão do recurso',
                description: processo.decisaoRecurso === 'procedente'
                  ? 'Decisão do recurso: Procedente / Procedente parcialmente.'
                  : processo.decisaoRecurso === 'improcedente'
                  ? 'Decisão do recurso: Improcedente.'
                  : 'Aguardando decisão colegial do provimento ou não provimento do recurso.',
                completed: !!processo.decisaoRecurso,
                active: processo.recursoDecisaoInstrutor && !processo.decisaoRecurso,
                key: 'decisao_recurso',
                attachments: processo.anexos['decisao_recurso'] || [],
                actions: [{ label: '✏️ Rever Decisão do Recurso', stepNumber: 3, subStep: 3, isReview: true }]
              });

              naoAceitesChildren.push({
                title: 'Recorreu',
                description: 'Interposição de recurso da decisão de indeferimento.',
                completed: !!(processo.recursoDecisaoInstrutor && processo.decisaoRecurso),
                active: !(processo.recursoDecisaoInstrutor && processo.decisaoRecurso),
                key: 'recurso_recorreu',
                subParts: recursoChildren
              });
            }
          }

          dilArguidoChildren.push({
            title: 'Não aceites pelo instrutor',
            description: processo.diligenciasNaoAceites 
              ? 'Diligências da defesa indeferidas pelo instrutor por improcedência ou irrelevância.'
              : 'Verificação das propostas de diligências não aceites pelo instrutor.',
            completed: !!processo.diligenciasNaoAceites,
            active: !processo.diligenciasNaoAceites,
            key: 'dil_nao_aceites',
            attachments: processo.anexos['dil_nao_aceites'] || [],
            actions: [{ label: '✏️ Gerir Pronúncia d/ Instrutor', stepNumber: 3, subStep: 3, isReview: true }],
            subParts: naoAceitesChildren.length > 0 ? naoAceitesChildren : undefined
          });

          // Determinadas pela decisão do recurso
          if (processo.decisaoRecurso === 'procedente') {
            dilArguidoChildren.push({
              title: 'Determinadas pela decisão do recurso',
              description: processo.diligenciasDeterminadasRecurso
                ? 'Diligências determinadas pela decisão do recurso e integradas na instrução.'
                : 'Verificação das diligências a realizar conforme decisão do recurso.',
              completed: !!processo.diligenciasDeterminadasRecurso,
              active: !processo.diligenciasDeterminadasRecurso,
              key: 'dil_determinadas_recurso',
              attachments: processo.anexos['dil_determinadas_recurso'] || [],
              actions: [{ label: '✏️ Gerir Pronúncia d/ Instrutor', stepNumber: 3, subStep: 3, isReview: true }]
            });
          }
        }

        subPartsDiligencias.push({
          title: 'Diligências sugeridas pelo arguido',
          description: processo.diligenciasArguido 
            ? 'Registada a intenção e propostas de diligências do arguido.'
            : 'Defesa e junção de provas instruídas diretamente pelo arguido.',
          completed: !!processo.diligenciasArguido,
          active: !processo.diligenciasArguido,
          key: 'dil_arguido',
          attachments: processo.anexos['dil_arguido'] || [],
          actions: [{ label: processo.diligenciasArguido ? '✏️ Alterar Diligências Arguido' : '⚡ Registar Diligências Arguido', stepNumber: 3, subStep: 3, isReview: !!processo.diligenciasArguido }],
          subParts: dilArguidoChildren.length > 0 ? dilArguidoChildren : undefined
        });

        nodes.push({
          title: 'Diligências de Instrução',
          description: 'Registo e acompanhamento das diligências na recolha de provas.',
          completed: !!(processo.diligenciasInstrutor || processo.diligenciasArguido),
          active: true,
          key: 'diligencias_fase',
          subParts: subPartsDiligencias
        });
      }
    }
  }

  // Step 4: Conclusão da Instrução
  if (processo.iniciarInstrucao) {
    const subPartsConclusao: SubPartItem[] = [];

    if (processo.conclusaoIndicios === 'existem') {
      subPartsConclusao.push({
        title: 'Existem indícios de infração',
        description: 'A instrução concluiu pela existência de indícios fundamentados.',
        completed: true,
        active: false,
        key: 'indicios_existem'
      });
    } else if (processo.conclusaoIndicios === 'nao_existem') {
      subPartsConclusao.push({
        title: 'Não existem indícios de infração',
        description: 'A instrução concluiu pelo arquivamento por falta de indícios.',
        completed: true,
        active: false,
        key: 'indicios_nao_existem'
      });

      if (processo.relatorioFinal) {
        subPartsConclusao.push({
          title: 'Elaboração de relatório final remetido ao CSMJ (10 dias)',
          description: 'Relatório final elaborado pelo instrutor formalizando a ausência de indícios.',
          completed: true,
          active: false,
          key: 'conclusao_relatorio',
          attachments: processo.anexos['conclusao_relatorio'] || [],
          actions: [{ label: '✏️ Gerir Relatório', stepNumber: 3, subStep: 4, isReview: true }]
        });
      }

      if (processo.apresentacaoDL) {
        const cycles = processo.dlCycles || [
          {
            id: 'cycle_1',
            inconsistencias: processo.dlInconsistencias || null,
            remessaPlenario: processo.dlRemessaPlenario || false,
            decideDevolucao: processo.dlDecideDevolucao || false,
            devolucaoInstrutor: processo.dlDevolucaoInstrutor || false,
            sanaInconsistencia: processo.dlSanaInconsistencia || false,
          }
        ];

        cycles.forEach((cycle, idx) => {
          const cycleId = cycle.id || `cycle_${idx + 1}`;
          const subPartsDL: SubPartItem[] = [];

          if (cycle.inconsistencias === 'deteta') {
            subPartsDL.push({
              title: 'Deteta inconsistências/erros',
              description: 'O Departamento Legal identificou inconformidades formais ou materiais no processo.',
              completed: true,
              active: false,
              key: `dl_deteta_${cycleId}`
            });

            if (cycle.remessaPlenario) {
              subPartsDL.push({
                title: 'Remessa ao Plenário/Comissão Permanente',
                completed: true,
                active: false,
                key: `dl_remessa_plenario_${cycleId}`,
                attachments: processo.anexos[`dl_remessa_plenario_${cycleId}`] || processo.anexos['dl_remessa_plenario'] || []
              });
            }
            if (cycle.decideDevolucao) {
              subPartsDL.push({
                title: 'Decide a devolução ao instrutor para sanação',
                completed: true,
                active: false,
                key: `dl_decide_devolucao_${cycleId}`,
                attachments: processo.anexos[`dl_decide_devolucao_${cycleId}`] || processo.anexos['dl_decide_devolucao'] || []
              });
            }
            if (cycle.devolucaoInstrutor) {
              subPartsDL.push({
                title: 'Devolução ao instrutor',
                completed: true,
                active: false,
                key: `dl_devolucao_instrutor_${cycleId}`,
                attachments: processo.anexos[`dl_devolucao_instrutor_${cycleId}`] || processo.anexos['dl_devolucao_instrutor'] || []
              });
            }
            if (cycle.sanaInconsistencia) {
              subPartsDL.push({
                title: 'Instrutor sana inconsistência/erro',
                completed: true,
                active: false,
                key: `dl_sana_inconsistencia_${cycleId}`,
                attachments: processo.anexos[`dl_sana_inconsistencia_${cycleId}`] || processo.anexos['dl_sana_inconsistencia'] || []
              });
            }
          } else if (cycle.inconsistencias === 'nao_deteta') {
            subPartsDL.push({
              title: 'Não deteta inconsistências/erros',
              description: 'O Departamento Legal validou a regularidade da instrução.',
              completed: true,
              active: false,
              key: `dl_nao_deteta_${cycleId}`
            });
          }

          subPartsConclusao.push({
            title: `Análise do Departamento Legal (Ciclo ${idx + 1})`,
            completed: cycle.inconsistencias !== null,
            active: cycle.inconsistencias === null,
            key: `conclusao_apresentacao_dl_${cycleId}`,
            attachments: processo.anexos[`conclusao_apresentacao_dl_${cycleId}`] || processo.anexos['conclusao_apresentacao_dl'] || [],
            actions: [{ label: `✏️ Gerir Análise DL (Ciclo ${idx + 1})`, stepNumber: 3, subStep: 4, isReview: true }],
            subParts: subPartsDL.length > 0 ? subPartsDL : undefined
          });
        });
      }

      const lastCycle = processo.dlCycles ? processo.dlCycles[processo.dlCycles.length - 1] : null;
      const showFaseSeguinte = lastCycle ? (lastCycle.inconsistencias === 'nao_deteta') : 
                               (processo.dlInconsistencias === 'nao_deteta') || 
                               (processo.dlInconsistencias === 'deteta' && processo.dlSanaInconsistencia);

      if (processo.apresentacaoDL && showFaseSeguinte) {
        const subPartsSeguinte: SubPartItem[] = [];

        subPartsSeguinte.push({
          title: 'Elaboração de parecer remetido à Secretaria-Geral',
          completed: processo.faseSeguinteParecer,
          active: !processo.faseSeguinteParecer,
          key: 'fase_parecer',
          attachments: processo.anexos['fase_parecer'] || [],
          actions: [{ label: processo.faseSeguinteParecer ? '✏️ Rever/Editar Parecer' : '⚡ Registar Parecer', stepNumber: 3, subStep: 4, isReview: true }]
        });

        subPartsSeguinte.push({
          title: 'Secretaria-Geral envia ao Presidente do CSMJ',
          completed: processo.faseSeguinteEnvioPres,
          active: processo.faseSeguinteParecer && !processo.faseSeguinteEnvioPres,
          key: 'fase_envio_pres',
          attachments: processo.anexos['fase_envio_pres'] || [],
          actions: [{ label: processo.faseSeguinteEnvioPres ? '✏️ Rever/Editar Envio' : '⚡ Registar Envio Presidencial', stepNumber: 3, subStep: 4, isReview: true }]
        });

        subPartsConclusao.push({
          title: 'Trâmites de Envio da Conclusão',
          description: 'Parecer do departamento legal e remessa presidencial ao CSMJ.',
          completed: !!processo.faseSeguinteEnvioPres,
          active: !processo.faseSeguinteEnvioPres,
          key: 'fase_seguinte_conclusao',
          subParts: subPartsSeguinte
        });
      }
    }

    nodes.push({
      title: 'Conclusão da Instrução',
      description: processo.conclusaoIndicios 
        ? `Deliberação: ${processo.conclusaoIndicios === 'existem' ? 'Existem indícios de infração.' : 'Não existem indícios.'}`
        : 'Instrução pendente de conclusão pelo instrutor.',
      completed: processo.conclusaoIndicios !== null && (processo.conclusaoIndicios === 'nao_existem' || !!processo.faseSeguinteEnvioPres),
      active: processo.conclusaoIndicios === null || (processo.conclusaoIndicios === 'existem' && !processo.faseSeguinteEnvioPres),
      key: 'conclusao_instrucao_fase',
      subParts: subPartsConclusao.length > 0 ? subPartsConclusao : undefined,
      actions: [{ label: processo.conclusaoIndicios ? '✏️ Alterar Conclusão da Instrução' : '⚡ Registar Conclusão da Instrução', stepNumber: 3, subStep: 4, isReview: !!processo.conclusaoIndicios }]
    });

    // New Capítulo III: Fase da Decisão
    if (processo.iniciarInstrucao) {
      const subPartsDecisao: SubPartItem[] = [];

      // 1. Convocação do Plenário/Comissão Permanente (12 meses)
      subPartsDecisao.push({
        title: 'Convocação do Plenário/Comissão Permanente (12 meses)',
        completed: !!processo.faseSeguinteConvocacao,
        active: processo.faseSeguinteEnvioPres && !processo.faseSeguinteConvocacao && !processo.comunicacaoArguido && !processo.arquivado,
        key: 'fase_convocacao',
        attachments: processo.anexos['fase_convocacao'] || [],
        actions: [{ label: processo.faseSeguinteConvocacao ? '✏️ Rever/Editar Convocação' : '⚡ Registar Convocação', stepNumber: 3, subStep: 5, isReview: true }]
      });

      // 2. Decisão (Flat level, same level as Convocação!)
      if (processo.convocaoDecisao === 'sancoes') {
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
        const selectedLabels = (processo.sancoesAplicadas || [])
          .map(id => labelMap[id] || id);
        
        const description = selectedLabels.length > 0 
          ? `Sanções aplicadas: ${selectedLabels.join(', ')}.`
          : 'Nenhuma sanção selecionada ainda.';

        subPartsDecisao.push({
          title: 'Decisão: Aplicação de sanções',
          description,
          completed: true,
          active: false,
          key: 'convocao_sancoes',
          attachments: processo.anexos['convocao_decisao'] || [],
          actions: [{ label: '✏️ Editar Decisão', stepNumber: 3, subStep: 5, isReview: true }]
        });
      } else if (processo.convocaoDecisao === 'arquivamento') {
        subPartsDecisao.push({
          title: 'Decisão: Arquivamento do processo',
          completed: true,
          active: false,
          key: 'convocao_arquivamento',
          attachments: processo.anexos['convocao_decisao'] || [],
          actions: [{ label: '✏️ Editar Decisão', stepNumber: 3, subStep: 5, isReview: true }]
        });
      } else {
        subPartsDecisao.push({
          title: 'Decisão pendente (Aplicação de sanções / Arquivamento)',
          completed: false,
          active: !!processo.faseSeguinteConvocacao && !processo.comunicacaoArguido && !processo.arquivado,
          key: 'convocao_pendente_decisao',
          actions: [{ label: '⚡ Registar Decisão', stepNumber: 3, subStep: 5, isReview: true }]
        });
      }

      // 3. Comunicação ao arguido
      subPartsDecisao.push({
        title: 'Comunicação ao arguido',
        description: processo.comunicacaoArguido 
          ? 'O arguido foi oficialmente notificado da deliberação final. Processo concluído e findo.' 
          : 'Pendente de comunicação oficial ao arguido.',
        completed: !!processo.comunicacaoArguido,
        active: processo.faseSeguinteConvocacao && processo.convocaoDecisao !== null && !processo.comunicacaoArguido && !processo.arquivado,
        key: 'fase_comunicacao_arguido',
        attachments: processo.anexos['fase_comunicacao_arguido_doc'] || [],
        actions: [{ label: processo.comunicacaoArguido ? '✏️ Rever Comunicação' : '⚡ Registar Comunicação', stepNumber: 3, subStep: 5, isReview: true }]
      });

      nodes.push({
        title: 'Fase da Decisão',
        description: processo.comunicacaoArguido 
          ? 'Processo Findo: Decisão final comunicada e trâmites encerrados.' 
          : 'Fase de julgamento e deliberação plenária sobre a infração disciplinar.',
        completed: !!processo.comunicacaoArguido,
        active: processo.faseSeguinteEnvioPres && !processo.comunicacaoArguido && !processo.arquivado && !processo.revisaoAtiva,
        key: 'fase_decisao_csmj',
        subParts: subPartsDecisao
      });
    }
  }

  if (processo.revisaoAtiva) {
    const isCompleted = processo.revisaoComunicacaoArguido === true || processo.revisaoArquivada === true;
    nodes.push({
      title: 'Revisão das Decisões Disciplinares',
      description: processo.revisaoArquivada 
        ? 'O processo de revisão foi arquivado por improcedência pelo CSMJ.'
        : isCompleted 
        ? 'Revisão concluída com deliberação final.'
        : 'Processo de revisão de decisão disciplinar ativo.',
      completed: isCompleted,
      active: !isCompleted,
      key: 'revisao_decisoes_disciplinares',
      attachments: processo.anexos['revisao_decisoes_disciplinares'] || []
    });
  }

  const handleUpload = (key: string, files: FileList | null) => {
    if (!files || files.length === 0) return;
    
    let currentAnexos = { ...(processo.anexos || {}) };
    let filesLoaded = 0;
    const totalFiles = files.length;
    const newMetas: AnexoMeta[] = [];

    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const meta: AnexoMeta = {
          id: Math.random().toString(36).substring(2, 11),
          name: file.name,
          size: file.size,
          type: file.type,
          dataUrl: reader.result as string,
        };
        newMetas.push(meta);
        filesLoaded++;

        if (filesLoaded === totalFiles) {
          const updatedAnexos = {
            ...currentAnexos,
            [key]: [...(currentAnexos[key] || []), ...newMetas]
          };
          const updatedProcess: Processo = {
            ...processo,
            anexos: updatedAnexos,
            updatedAt: Date.now()
          };
          if (onUpdateProcess) {
            onUpdateProcess(updatedProcess);
          }
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleRemoveFile = (key: string, fileId: string) => {
    setConfirmDialog({
      title: 'Mover Documento para a Lixeira?',
      message: 'Deseja mover este documento para o Arquivo de Segurança / Lixeira? Poderá recuperá-lo a qualquer momento.',
      confirmText: 'Mover para Lixeira',
      cancelText: 'Anular',
      isDestructive: true,
      onConfirm: () => {
        const currentAnexos = { ...(processo.anexos || {}) };
        const targetList = currentAnexos[key] || [];
        const fileToSoftDelete = targetList.find(f => f.id === fileId);
        
        if (fileToSoftDelete) {
          const updatedAnexos = {
            ...currentAnexos,
            [key]: targetList.filter(f => f.id !== fileId)
          };
          const currentDeletedAnexos = processo.deletedAnexos || [];
          const updatedDeletedAnexos = [
            ...currentDeletedAnexos,
            {
              key,
              anexo: fileToSoftDelete,
              deletedAt: Date.now()
            }
          ];
          
          const updatedProcess: Processo = {
            ...processo,
            anexos: updatedAnexos,
            deletedAnexos: updatedDeletedAnexos,
            updatedAt: Date.now()
          };
          if (onUpdateProcess) {
            onUpdateProcess(updatedProcess);
          }
        }
        setConfirmDialog(null);
      }
    });
  };

  const handleUpdateFileNotes = (key: string, fileId: string, notes: string) => {
    const currentAnexos = { ...(processo.anexos || {}) };
    const updatedList = (currentAnexos[key] || []).map(f => f.id === fileId ? { ...f, notes } : f);
    const updatedProcess: Processo = {
      ...processo,
      anexos: {
        ...currentAnexos,
        [key]: updatedList
      },
      updatedAt: Date.now()
    };
    if (onUpdateProcess) {
      onUpdateProcess(updatedProcess);
    }
  };

  // Recursive renderer for subParts
  const renderSubParts = (parts: SubPartItem[], depth = 1): React.ReactNode => {
    return (
      <div className={`relative space-y-4 ${
        depth > 1 
          ? 'pl-5 md:pl-6 border-l border-dashed border-slate-200 mt-3 ml-2.5' 
          : 'pl-1'
      }`}>
        {parts.map((sub, sIdx) => {
          const subIsDone = sub.completed;
          const subIsActive = sub.active;

          return (
            <div 
              key={`${sub.key || 'sub'}-${sIdx}`}
              className={`relative transition-all duration-200 ${
                subIsActive 
                  ? 'opacity-100' 
                  : subIsDone 
                  ? 'opacity-95' 
                  : 'opacity-55 hover:opacity-100'
              }`}
            >
              {/* Thin thread connecting items in the same list */}
              {sIdx < parts.length - 1 && (
                <div className="absolute left-[9px] top-6 bottom-[-20px] w-[1px] bg-slate-200/70" />
              )}

              {/* Flex row with status circle on left and content card on the right */}
              <div className="flex items-start gap-4">
                {/* Custom-styled status node */}
                <div className="relative shrink-0 mt-0.5">
                  <span className={`w-5 h-5 rounded-full flex items-center justify-center border text-[9px] font-black shadow-3xs transition-all duration-200 ${
                    subIsDone 
                      ? 'bg-emerald-500 border-emerald-600 text-white' 
                      : subIsActive 
                      ? 'bg-indigo-600 border-indigo-700 text-white' 
                      : 'bg-white border-slate-300 text-slate-400'
                  }`}>
                    {subIsDone ? '✓' : subIsActive ? '•' : ''}
                  </span>
                </div>

                {/* Content area - Styled search/management look with elegant left border and flat bg */}
                <div className={`flex-1 min-w-0 p-3.5 rounded-r-xl rounded-l-xs border-l-3 border-y-0 border-r-0 transition-all duration-200 ${
                  subIsActive 
                    ? 'bg-indigo-50/35 border-indigo-600 shadow-3xs' 
                    : subIsDone 
                    ? 'bg-emerald-50/15 border-emerald-500/80 hover:bg-emerald-50/25' 
                    : 'bg-slate-50/20 border-slate-200/80 hover:bg-slate-50/30'
                }`}>
                  <div 
                    onClick={() => {
                      if (sub.subParts && sub.subParts.length > 0) {
                        toggleKey(sub.key || sub.title);
                      }
                    }}
                    className={`flex items-center justify-between gap-3 flex-wrap ${sub.subParts && sub.subParts.length > 0 ? 'cursor-pointer hover:text-indigo-600 select-none' : ''}`}
                  >
                    <div className="flex items-center gap-1.5">
                      {sub.subParts && sub.subParts.length > 0 && (
                        <span className="text-indigo-600 font-bold text-[10px]">
                          {isExpanded(sub.key || sub.title) ? '▼' : '▶'}
                        </span>
                      )}
                      <h5 className={`text-xs font-extrabold tracking-tight ${
                        subIsDone ? 'text-slate-800' : subIsActive ? 'text-indigo-950' : 'text-slate-500'
                      }`}>
                        {sub.title}
                      </h5>
                    </div>
                    <div className="flex items-center gap-1.5 ml-auto">
                      <span className={`text-[9px] font-extrabold tracking-wide px-2 py-0.5 rounded-full border ${
                        subIsDone 
                          ? 'bg-emerald-50/85 text-emerald-700 border-emerald-100' 
                          : subIsActive 
                          ? 'bg-indigo-50 text-indigo-700 border-indigo-100 animate-pulse' 
                          : 'bg-slate-105 text-slate-500 border-slate-200'
                      }`}>
                        {subIsDone ? 'Concluído' : subIsActive ? 'Em curso' : 'Pendente'}
                      </span>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          const subKey = sub.key || sub.title;
                          setNotesModalData({ nodeKey: subKey, nodeTitle: sub.title });
                        }}
                        className="group relative text-[9px] text-indigo-650 hover:text-indigo-800 font-black flex items-center gap-1 cursor-pointer transition py-0.5 px-2 bg-indigo-55/15 hover:bg-indigo-55/30 border border-indigo-150/40 rounded-md shrink-0 select-none shadow-3xs"
                      >
                        <MessageSquare size={10} className="text-indigo-600" />
                        <span>
                          {((processo.notes || []).filter(n => n.nodeKey === (sub.key || sub.title)).length > 0)
                            ? `Notas (${(processo.notes || []).filter(n => n.nodeKey === (sub.key || sub.title)).length})`
                            : 'Criar Nota'}
                        </span>

                        {/* Tooltip Popover */}
                        <div className="absolute bottom-full mb-2 right-0 w-72 md:w-80 bg-slate-900 text-white text-xs rounded-xl shadow-xl p-3 text-left pointer-events-none invisible opacity-0 group-hover:visible group-hover:opacity-100 transition-all duration-200 z-50 border border-slate-800 font-semibold normal-case">
                          <div className="font-extrabold text-[10px] uppercase tracking-wider text-indigo-400 mb-2 pb-1 border-b border-slate-800 flex justify-between items-center">
                            <span>Notas do Trâmite</span>
                            <span className="text-[9px] text-slate-400 normal-case font-medium">Clique para editar</span>
                          </div>
                          {((processo.notes || []).filter(n => n.nodeKey === (sub.key || sub.title)).length === 0) ? (
                            <p className="text-[11px] text-slate-400 font-medium italic">Nenhuma nota registada neste trâmite. Clique para criar.</p>
                          ) : (
                            <div className="max-h-40 overflow-y-auto space-y-2 pr-1">
                              {(processo.notes || []).filter(n => n.nodeKey === (sub.key || sub.title)).map((note, noteIdx) => (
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
                    </div>
                  </div>

                  {sub.description && (
                    <p className={`text-[11px] leading-relaxed mt-1.5 ${
                      subIsDone ? 'text-slate-500' : subIsActive ? 'text-slate-700/90 font-medium' : 'text-slate-400'
                    }`}>
                      {sub.description}
                    </p>
                  )}

                  {/* SubPart specific attachments */}
                  <div className="mt-3 space-y-2">
                    {sub.attachments && sub.attachments.length > 0 ? (
                      <div>
                        <p className="text-[9px] font-black text-slate-450 uppercase tracking-widest mb-1.5 flex items-center gap-1">
                          <FileText size={10} className="text-indigo-500" />
                          Doc. Anexada ({sub.attachments.length})
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {sub.attachments.map((anexo, aIdx) => {
                            const isBeingPreviewed = selectedFile?.id === anexo.id;
                            return (
                              <div 
                                key={`${anexo.id || 'anexo'}-${aIdx}`}
                                className={`flex flex-col gap-1.5 p-2 bg-white rounded-lg border shadow-3xs transition hover:border-indigo-400 ${
                                  isBeingPreviewed ? 'border-indigo-500 ring-2 ring-indigo-550/15 bg-indigo-50/5' : 'border-slate-150'
                                }`}
                              >
                                <div className="flex items-center justify-between w-full">
                                  <div 
                                    onClick={() => setSelectedFile(anexo)}
                                    className="flex items-center gap-2 min-w-0 cursor-pointer flex-1 group/item"
                                    title="Clique para visualizar documento"
                                  >
                                    <FileText size={13} className={`shrink-0 transition group-hover/item:scale-110 ${
                                      isBeingPreviewed ? 'text-indigo-600' : 'text-slate-400 group-hover/item:text-indigo-550'
                                    }`} />
                                    <div className="min-w-0">
                                      <p className={`text-[10px] font-bold truncate pr-1 transition ${
                                        isBeingPreviewed ? 'text-indigo-900 font-extrabold' : 'text-slate-705 group-hover/item:text-indigo-700'
                                      }`} title={anexo.name}>
                                        {anexo.name}
                                      </p>
                                      <p className="text-[8px] text-slate-400 font-semibold">{formatBytes(anexo.size)}</p>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      onClick={() => setSelectedFile(anexo)}
                                      title="Visualizar no painel"
                                      className={`p-1 rounded-md border shadow-3xs transition cursor-pointer ${
                                        isBeingPreviewed 
                                          ? 'bg-indigo-600 border-indigo-600 text-white' 
                                          : 'bg-slate-50 hover:bg-indigo-55 text-slate-500 hover:text-indigo-600 border-slate-200'
                                      }`}
                                    >
                                      <Eye size={10} />
                                    </button>
                                    <button
                                      onClick={() => handleDownloadFile(anexo)}
                                      title="Descarregar Ficheiro Comprovativo"
                                      className="p-1 bg-slate-50 hover:bg-indigo-55/60 text-slate-500 hover:text-indigo-650 rounded-md border border-slate-200 shadow-3xs transition cursor-pointer"
                                    >
                                      <Download size={10} />
                                    </button>
                                    <button
                                      onClick={() => handleRemoveFile(sub.key, anexo.id!)}
                                      title="Remover Ficheiro Comprovativo"
                                      className="p-1 bg-slate-50 hover:bg-red-50 hover:text-red-650 text-slate-400 rounded-md border border-slate-200 shadow-3xs transition cursor-pointer"
                                    >
                                      <Trash2 size={10} />
                                    </button>
                                  </div>
                                </div>
                                
                                <input 
                                  type="text"
                                  placeholder="Observações / Notas (opcional)"
                                  value={anexo.notes || ''}
                                  onChange={(e) => handleUpdateFileNotes(sub.key, anexo.id!, e.target.value)}
                                  className="w-full text-[9px] px-2 py-0.5 border border-slate-150 rounded bg-slate-50/50 text-slate-800 placeholder-slate-400 focus:outline-hidden focus:border-indigo-400 focus:bg-white focus:ring-1 focus:ring-indigo-400 transition"
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (!sub.subParts || sub.subParts.length === 0) ? (
                      <div className="text-[9px] text-slate-400 italic flex items-center gap-1">
                        <FileText size={9} className="text-slate-350" />
                        Sem documentos associados.
                      </div>
                    ) : null}

                    {/* Direct Upload Trigger */}
                    {(!sub.subParts || sub.subParts.length === 0) && (
                      <div className="flex items-center gap-2">
                        <label 
                          htmlFor={`upload-${sub.key}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-slate-50 text-slate-600 rounded-lg text-[9px] font-bold cursor-pointer transition active:scale-95 border border-slate-200 shadow-3xs"
                        >
                          <Plus size={10} className="text-indigo-650" />
                          <span>Anexar Ficheiro</span>
                        </label>
                        <input 
                          id={`upload-${sub.key}`}
                          type="file"
                          multiple
                          className="hidden"
                          onChange={(e) => handleUpload(sub.key, e.target.files)}
                        />
                      </div>
                    )}
                  </div>

                  {/* Actions specific to this subPart */}
                  {sub.actions && sub.actions.length > 0 && (
                    <div className="mt-3.5 flex flex-wrap gap-2">
                      {sub.actions.map((act, actIdx) => (
                        <button
                          key={actIdx}
                          onClick={() => onResume(processo.id!, act.stepNumber, act.subStep)}
                          className={`px-3 py-1.5 rounded-lg text-[9px] font-black transition duration-150 flex items-center gap-1.5 shadow-3xs border cursor-pointer active:scale-95 ${
                            act.isReview 
                              ? 'bg-white hover:bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300' 
                              : 'bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-600 shadow-sm shadow-indigo-100'
                          }`}
                        >
                          <span>{act.label}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Recursive child subParts */}
                  {sub.subParts && sub.subParts.length > 0 && isExpanded(sub.key || sub.title) && (
                    <div className="mt-3">
                      {renderSubParts(sub.subParts, depth + 1)}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderNodeCard = (node: typeof nodes[number]) => {
    const isDone = node.completed;
    const isActive = node.active;

    return (
      <div className={`p-5 rounded-2xl border transition duration-150 ${
        isDone 
          ? 'bg-white border-slate-200 shadow-sm' 
          : isActive 
          ? 'bg-indigo-50/40 border-indigo-200' 
          : 'bg-slate-50/50 border-slate-100 text-slate-400'
      }`}>
        <div 
          onClick={() => {
            if (node.subParts && node.subParts.length > 0) {
              toggleKey(node.key);
            }
          }}
          className={`flex items-center justify-between flex-wrap gap-2 mb-1.5 ${node.subParts && node.subParts.length > 0 ? 'cursor-pointer hover:text-indigo-600 select-none' : ''}`}
        >
          <div className="flex items-center gap-2">
            {node.subParts && node.subParts.length > 0 && (
              <span className="text-indigo-600 font-bold text-sm">
                {isExpanded(node.key) ? '▼' : '▶'}
              </span>
            )}
            <h4 className={`text-base font-black ${
              isDone ? 'text-slate-800' : isActive ? 'text-indigo-900' : 'text-slate-450'
            }`}>
              {node.title}
            </h4>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md ${
              isDone 
                ? 'bg-green-50 text-green-700 border border-green-150' 
                : isActive 
                ? 'bg-indigo-50 text-indigo-700 border border-indigo-150' 
                : 'bg-slate-100 text-slate-400'
            }`}>
              {isDone ? 'Concluído' : isActive ? 'Em Curso' : 'Pendente'}
            </span>

            <button
              onClick={(e) => {
                e.stopPropagation();
                setNotesModalData({ nodeKey: node.key, nodeTitle: node.title });
              }}
              className="group relative text-[10px] text-indigo-650 hover:text-indigo-800 font-black flex items-center gap-1 cursor-pointer transition py-1 px-2.5 bg-indigo-55/20 hover:bg-indigo-55/35 border border-indigo-200/50 rounded-lg shrink-0 select-none shadow-3xs"
            >
              <MessageSquare size={11} className="text-indigo-600" />
              <span>
                {((processo.notes || []).filter(n => n.nodeKey === node.key).length > 0)
                  ? `Notas (${(processo.notes || []).filter(n => n.nodeKey === node.key).length})`
                  : 'Criar Nota'}
              </span>

              {/* Tooltip Popover */}
              <div className="absolute bottom-full mb-2 right-0 w-72 md:w-80 bg-slate-900 text-white text-xs rounded-xl shadow-xl p-3 text-left pointer-events-none invisible opacity-0 group-hover:visible group-hover:opacity-100 transition-all duration-200 z-50 border border-slate-800 font-semibold normal-case">
                <div className="font-extrabold text-[10px] uppercase tracking-wider text-indigo-400 mb-2 pb-1 border-b border-slate-800 flex justify-between items-center">
                  <span>Notas da Secção</span>
                  <span className="text-[9px] text-slate-400 normal-case font-medium">Clique para editar</span>
                </div>
                {((processo.notes || []).filter(n => n.nodeKey === node.key).length === 0) ? (
                  <p className="text-[11px] text-slate-400 font-medium italic">Nenhuma nota registada nesta secção. Clique para criar.</p>
                ) : (
                  <div className="max-h-40 overflow-y-auto space-y-2 pr-1">
                    {(processo.notes || []).filter(n => n.nodeKey === node.key).map((note, noteIdx) => (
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
          </div>
        </div>

        {node.description && (
          <p className={`text-sm leading-relaxed ${
            isDone ? 'text-slate-500' : isActive ? 'text-indigo-700/80' : 'text-slate-400'
          }`}>
            {node.description}
          </p>
        )}

        {node.key === 'revisao_decisoes_disciplinares' && (
          <div className="mt-5 p-5 bg-white border border-slate-150 rounded-2xl space-y-5 text-slate-700 shadow-3xs">
            <h5 className="text-sm font-black text-indigo-700 uppercase tracking-wider border-b border-slate-100 pb-2 flex items-center gap-1.5">
              <Scale size={16} />
              <span>Etapas de Revisão</span>
            </h5>
            
            <div className="space-y-4">
              {/* Passo 1 */}
              <div className="flex items-start gap-3">
                <input 
                  type="checkbox" 
                  id="rev_req"
                  className="w-4.5 h-4.5 rounded text-indigo-600 focus:ring-indigo-500 accent-indigo-600 mt-0.5 cursor-pointer"
                  checked={processo.revisaoRequerida || false}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    const updated = {
                      ...processo,
                      revisaoRequerida: checked,
                      updatedAt: Date.now()
                    };
                    if (!checked) {
                      // Reset downstream
                      updated.revisaoCsmjAprecia = null;
                      updated.revisaoNovoInstrutor = false;
                      updated.revisaoInstrutorAprecia = false;
                      updated.revisaoInstrutorInforma = false;
                      updated.revisaoCsmjDelibera = null;
                      updated.revisaoSancoesAplicadas = [];
                      updated.revisaoComunicacaoArguido = false;
                      updated.revisaoArquivada = false;
                    }
                    if (onUpdateProcess) onUpdateProcess(updated);
                  }}
                />
                <label htmlFor="rev_req" className="text-xs font-semibold text-slate-750 cursor-pointer select-none">
                  <span className="font-bold text-slate-900 block mb-0.5">1. Requerimento do Arguido</span>
                  Arguido requer a revisão, em qualquer momento, sempre que surjam novas circunstâncias/novos meios de prova
                </label>
              </div>

              {/* Passo 2 - only if Passo 1 is checked */}
              {processo.revisaoRequerida && (
                <div className="ml-7 pl-4 border-l-2 border-indigo-50 space-y-3 pt-2">
                  <div className="flex items-start gap-3">
                    <input 
                      type="checkbox" 
                      id="rev_csmj_aprecia_check"
                      className="w-4.5 h-4.5 rounded text-indigo-600 focus:ring-indigo-500 accent-indigo-600 mt-0.5 cursor-pointer"
                      checked={processo.revisaoCsmjAprecia !== undefined && processo.revisaoCsmjAprecia !== null}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        const updated = {
                          ...processo,
                          revisaoCsmjAprecia: checked ? 'procedente' as const : null,
                          updatedAt: Date.now()
                        };
                        if (!checked) {
                          // Reset downstream
                          updated.revisaoNovoInstrutor = false;
                          updated.revisaoInstrutorAprecia = false;
                          updated.revisaoInstrutorInforma = false;
                          updated.revisaoCsmjDelibera = null;
                          updated.revisaoSancoesAplicadas = [];
                          updated.revisaoComunicacaoArguido = false;
                          updated.revisaoArquivada = false;
                        }
                        if (onUpdateProcess) onUpdateProcess(updated);
                      }}
                    />
                    <label htmlFor="rev_csmj_aprecia_check" className="text-xs font-semibold text-slate-750 cursor-pointer select-none flex-1">
                      <span className="font-bold text-slate-900 block mb-0.5">2. Apreciação do CSMJ</span>
                      CSMJ aprecia o pedido – 30 dias (Pode haver suspensão das sanções)
                    </label>
                  </div>

                  {/* Radio options for Passo 2 */}
                  {processo.revisaoCsmjAprecia !== undefined && processo.revisaoCsmjAprecia !== null && (
                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-150 space-y-2 mt-2 ml-7 max-w-md">
                      <p className="text-[10px] font-black uppercase text-indigo-700 tracking-wider mb-1">Deliberação do CSMJ:</p>
                      
                      <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-bold text-slate-700">
                        <input 
                          type="radio" 
                          name="csmj_aprec_dec" 
                          value="procedente"
                          checked={processo.revisaoCsmjAprecia === 'procedente'}
                          onChange={() => {
                            const updated = {
                              ...processo,
                              revisaoCsmjAprecia: 'procedente' as const,
                              revisaoArquivada: false,
                              updatedAt: Date.now()
                            };
                            if (onUpdateProcess) onUpdateProcess(updated);
                          }}
                          className="w-4 h-4 text-indigo-600 border-slate-300 focus:ring-indigo-500 cursor-pointer"
                        />
                        <span>Considera a revisão procedente</span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-bold text-slate-750">
                        <input 
                          type="radio" 
                          name="csmj_aprec_dec" 
                          value="improcedente"
                          checked={processo.revisaoCsmjAprecia === 'improcedente'}
                          onChange={() => {
                            const updated = {
                              ...processo,
                              revisaoCsmjAprecia: 'improcedente' as const,
                              revisaoArquivada: true,
                              // Reset downstream steps
                              revisaoNovoInstrutor: false,
                              revisaoInstrutorAprecia: false,
                              revisaoInstrutorInforma: false,
                              revisaoCsmjDelibera: null,
                              revisaoSancoesAplicadas: [],
                              revisaoComunicacaoArguido: false,
                              updatedAt: Date.now()
                            };
                            if (onUpdateProcess) onUpdateProcess(updated);
                          }}
                          className="w-4 h-4 text-red-600 border-slate-300 focus:ring-indigo-500 cursor-pointer"
                        />
                        <span>Não considera a revisão procedente (Arquivar revisão)</span>
                      </label>

                      {processo.revisaoArquivada && (
                        <div className="mt-3 p-3 bg-red-55/30 border border-red-200/80 rounded-xl text-red-800">
                          <p className="font-extrabold text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-600"></span>
                            Arquivado
                          </p>
                          <p className="mt-1 text-[11px] font-semibold leading-relaxed">
                            O processo de revisão terminou por improcedência. Mantém-se a decisão anterior de aplicação de sanção.
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Passos seguintes - only if Passo 1 is checked AND Passo 2 is 'procedente' */}
              {processo.revisaoRequerida && processo.revisaoCsmjAprecia === 'procedente' && !processo.revisaoArquivada && (
                <div className="ml-7 pl-4 border-l-2 border-emerald-100 space-y-4 pt-2">
                  
                  {/* Passo 3 */}
                  <div className="flex items-start gap-3">
                    <input 
                      type="checkbox" 
                      id="rev_novo_inst"
                      className="w-4.5 h-4.5 rounded text-indigo-600 focus:ring-indigo-500 accent-indigo-600 mt-0.5 cursor-pointer"
                      checked={processo.revisaoNovoInstrutor || false}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        const updated = {
                          ...processo,
                          revisaoNovoInstrutor: checked,
                          updatedAt: Date.now()
                        };
                        if (!checked) {
                          updated.revisaoInstrutorAprecia = false;
                          updated.revisaoInstrutorInforma = false;
                          updated.revisaoCsmjDelibera = null;
                          updated.revisaoSancoesAplicadas = [];
                          updated.revisaoComunicacaoArguido = false;
                        }
                        if (onUpdateProcess) onUpdateProcess(updated);
                      }}
                    />
                    <label htmlFor="rev_novo_inst" className="text-xs font-semibold text-slate-755 cursor-pointer select-none">
                      <span className="font-bold text-slate-900 block mb-0.5">3. Nomeação de Novo Instrutor</span>
                      CSMJ nomeia novo instrutor
                    </label>
                  </div>

                  {/* Passo 4 */}
                  {processo.revisaoNovoInstrutor && (
                    <div className="flex items-start gap-3">
                      <input 
                        type="checkbox" 
                        id="rev_inst_aprecia"
                        className="w-4.5 h-4.5 rounded text-indigo-600 focus:ring-indigo-500 accent-indigo-600 mt-0.5 cursor-pointer"
                        checked={processo.revisaoInstrutorAprecia || false}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          const updated = {
                            ...processo,
                            revisaoInstrutorAprecia: checked,
                            updatedAt: Date.now()
                          };
                          if (!checked) {
                            updated.revisaoInstrutorInforma = false;
                            updated.revisaoCsmjDelibera = null;
                            updated.revisaoSancoesAplicadas = [];
                            updated.revisaoComunicacaoArguido = false;
                          }
                          if (onUpdateProcess) onUpdateProcess(updated);
                        }}
                      />
                      <label htmlFor="rev_inst_aprecia" className="text-xs font-semibold text-slate-755 cursor-pointer select-none">
                        <span className="font-bold text-slate-900 block mb-0.5">4. Apreciação do Instrutor</span>
                        Instrutor aprecia o pedido
                      </label>
                    </div>
                  )}

                  {/* Passo 5 */}
                  {processo.revisaoInstrutorAprecia && (
                    <div className="flex items-start gap-3">
                      <input 
                        type="checkbox" 
                        id="rev_inst_informa"
                        className="w-4.5 h-4.5 rounded text-indigo-600 focus:ring-indigo-500 accent-indigo-600 mt-0.5 cursor-pointer"
                        checked={processo.revisaoInstrutorInforma || false}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          const updated = {
                            ...processo,
                            revisaoInstrutorInforma: checked,
                            updatedAt: Date.now()
                          };
                          if (!checked) {
                            updated.revisaoCsmjDelibera = null;
                            updated.revisaoSancoesAplicadas = [];
                            updated.revisaoComunicacaoArguido = false;
                          }
                          if (onUpdateProcess) onUpdateProcess(updated);
                        }}
                      />
                      <label htmlFor="rev_inst_informa" className="text-xs font-semibold text-slate-755 cursor-pointer select-none">
                        <span className="font-bold text-slate-900 block mb-0.5">5. Relatório do Instrutor</span>
                        Instrutor informa o CSMJ
                      </label>
                    </div>
                  )}

                  {/* Passo 6 */}
                  {processo.revisaoInstrutorInforma && (
                    <div className="space-y-3">
                      <div className="flex items-start gap-3">
                        <input 
                          type="checkbox" 
                          id="rev_csmj_delibera_check"
                          className="w-4.5 h-4.5 rounded text-indigo-600 focus:ring-indigo-500 accent-indigo-600 mt-0.5 cursor-pointer"
                          checked={processo.revisaoCsmjDelibera !== undefined && processo.revisaoCsmjDelibera !== null}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            const updated = {
                              ...processo,
                              revisaoCsmjDelibera: checked ? 'revogada' as const : null,
                              updatedAt: Date.now()
                            };
                            if (!checked) {
                              updated.revisaoSancoesAplicadas = [];
                              updated.revisaoComunicacaoArguido = false;
                            }
                            if (onUpdateProcess) onUpdateProcess(updated);
                          }}
                        />
                        <label htmlFor="rev_csmj_delibera_check" className="text-xs font-semibold text-slate-755 cursor-pointer select-none flex-1">
                          <span className="font-bold text-slate-900 block mb-0.5">6. Deliberação e Decisão Final do CSMJ</span>
                          CSMJ delibera sobre a revisão e toma uma decisão
                        </label>
                      </div>

                      {/* Options for Deliberação */}
                      {processo.revisaoCsmjDelibera !== undefined && processo.revisaoCsmjDelibera !== null && (
                        <div className="bg-indigo-50/30 p-4 rounded-xl border border-indigo-100 space-y-3 ml-7 max-w-md">
                          <p className="text-[10px] font-black uppercase text-indigo-700 tracking-wider">Decisão Final:</p>
                          
                          <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-bold text-slate-700">
                            <input 
                              type="radio" 
                              name="rev_dec_final" 
                              value="revogada"
                              checked={processo.revisaoCsmjDelibera === 'revogada'}
                              onChange={() => {
                                const updated = {
                                  ...processo,
                                  revisaoCsmjDelibera: 'revogada' as const,
                                  revisaoSancoesAplicadas: [],
                                  updatedAt: Date.now()
                                };
                                if (onUpdateProcess) onUpdateProcess(updated);
                              }}
                              className="w-4 h-4 text-indigo-600 border-slate-300 focus:ring-indigo-500 cursor-pointer"
                            />
                            <span>Revogação da decisão de aplicação de sanções</span>
                          </label>

                          <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-bold text-slate-750">
                            <input 
                              type="radio" 
                              name="rev_dec_final" 
                              value="alterada"
                              checked={processo.revisaoCsmjDelibera === 'alterada'}
                              onChange={() => {
                                const updated = {
                                  ...processo,
                                  revisaoCsmjDelibera: 'alterada' as const,
                                  revisaoSancoesAplicadas: processo.revisaoSancoesAplicadas || [],
                                  updatedAt: Date.now()
                                };
                                if (onUpdateProcess) onUpdateProcess(updated);
                              }}
                              className="w-4 h-4 text-indigo-600 border-slate-300 focus:ring-indigo-500 cursor-pointer"
                            />
                            <span>Alteração da decisão de aplicação de sanções</span>
                          </label>

                          <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-bold text-slate-750">
                            <input 
                              type="radio" 
                              name="rev_dec_final" 
                              value="manutencao"
                              checked={processo.revisaoCsmjDelibera === 'manutencao'}
                              onChange={() => {
                                const updated = {
                                  ...processo,
                                  revisaoCsmjDelibera: 'manutencao' as const,
                                  revisaoSancoesAplicadas: [],
                                  updatedAt: Date.now()
                                };
                                if (onUpdateProcess) onUpdateProcess(updated);
                              }}
                              className="w-4 h-4 text-indigo-600 border-slate-300 focus:ring-indigo-500 cursor-pointer"
                            />
                            <span>Manutenção da decisão anterior</span>
                          </label>

                          {/* Dynamic Feedback block */}
                          {processo.revisaoCsmjDelibera === 'revogada' && (
                            <div className="mt-2 p-2.5 bg-emerald-50 border border-emerald-150 rounded-lg text-emerald-800 text-[11px] font-semibold leading-relaxed">
                              Se esta opção for confirmada, a decisão final do processo passa a ser <strong>"Arquivado"</strong>.
                            </div>
                          )}

                          {processo.revisaoCsmjDelibera === 'manutencao' && (
                            <div className="mt-2 p-2.5 bg-blue-50 border border-blue-150 rounded-lg text-blue-800 text-[11px] font-semibold leading-relaxed">
                              Se esta opção for confirmada, <strong>vale a decisão anterior</strong> de aplicação de sanção.
                            </div>
                          )}

                          {/* Sanctions checkboxes if Alteração is chosen */}
                          {processo.revisaoCsmjDelibera === 'alterada' && (
                            <div className="mt-3 pl-4 border-l border-indigo-200/60 space-y-2 bg-white/60 p-3 rounded-lg">
                              <p className="text-[9px] font-black uppercase text-indigo-600/80 tracking-wider mb-1">Selecione as Sanções Aplicadas:</p>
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
                              ].map((sanc) => {
                                const activeSancs = processo.revisaoSancoesAplicadas || [];
                                const isSancChecked = activeSancs.includes(sanc.id);
                                return (
                                  <label key={sanc.id} className="flex items-center gap-2 cursor-pointer select-none text-xs text-slate-700 py-0.5 hover:bg-slate-50 rounded px-1 transition">
                                    <input 
                                      type="checkbox"
                                      checked={isSancChecked}
                                      onChange={() => {
                                        let nextSancs = [...activeSancs];
                                        if (isSancChecked) {
                                          nextSancs = nextSancs.filter(x => x !== sanc.id);
                                        } else {
                                          nextSancs.push(sanc.id);
                                        }
                                        const updated = {
                                          ...processo,
                                          revisaoSancoesAplicadas: nextSancs,
                                          updatedAt: Date.now()
                                        };
                                        if (onUpdateProcess) onUpdateProcess(updated);
                                      }}
                                      className="w-4 h-4 rounded text-indigo-600 border-slate-300 focus:ring-indigo-500 cursor-pointer"
                                    />
                                    <span>{sanc.label}</span>
                                  </label>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Passo 7 */}
                  {processo.revisaoCsmjDelibera && (
                    <div className="flex items-start gap-3">
                      <input 
                        type="checkbox" 
                        id="rev_comunicacao"
                        className="w-4.5 h-4.5 rounded text-indigo-600 focus:ring-indigo-500 accent-indigo-600 mt-0.5 cursor-pointer"
                        checked={processo.revisaoComunicacaoArguido || false}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          const updated = {
                            ...processo,
                            revisaoComunicacaoArguido: checked,
                            updatedAt: Date.now()
                          };
                          if (onUpdateProcess) onUpdateProcess(updated);
                        }}
                      />
                      <label htmlFor="rev_comunicacao" className="text-xs font-semibold text-slate-755 cursor-pointer select-none">
                        <span className="font-bold text-slate-900 block mb-0.5">7. Comunicação ao Arguido</span>
                        Comunicação ao arguido
                      </label>
                    </div>
                  )}

                </div>
              )}
            </div>
          </div>
        )}

        {/* Nested subParts list (integrating stages of multiple parts) */}
        {node.subParts && node.subParts.length > 0 && isExpanded(node.key) && (
          <div className="mt-5 space-y-4">
            <p className="text-[10px] font-black uppercase text-indigo-600 tracking-widest border-b border-slate-100 pb-1.5 mb-2">
              Fases e Partes Integrantes
            </p>
            {renderSubParts(node.subParts)}
          </div>
        )}

        {/* Attachments under this step if any (only if doesn't have child subParts to avoid repetition) */}
        {(!node.subParts || node.subParts.length === 0) && (
          <div className="mt-4 pt-3.5 border-t border-slate-150/60 space-y-3">
            {node.attachments && node.attachments.length > 0 ? (
              <div>
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1">
                  <FileText size={12} />
                  Documentação Associada ({node.attachments.length})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {node.attachments.map((anexo, idx) => {
                    const isBeingPreviewed = selectedFile?.id === anexo.id;
                    return (
                      <div 
                        key={`${anexo.id || 'anexo'}-${idx}`} 
                        className={`flex flex-col gap-1.5 p-2.5 rounded-xl border shadow-2xs transition hover:border-indigo-400 ${
                          isBeingPreviewed ? 'border-indigo-500 ring-2 ring-indigo-550/15 bg-indigo-50/5' : 'bg-slate-50/80 border-slate-150/60'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <div 
                            onClick={() => setSelectedFile(anexo)}
                            className="flex items-center gap-2 min-w-0 cursor-pointer flex-1 group/item"
                            title="Clique para visualizar documento"
                          >
                            <FileText size={16} className={`shrink-0 transition group-hover/item:scale-110 ${
                              isBeingPreviewed ? 'text-indigo-600' : 'text-slate-400 group-hover/item:text-indigo-550'
                            }`} />
                            <div className="min-w-0">
                              <p className={`text-xs font-semibold truncate pr-2 transition ${
                                isBeingPreviewed ? 'text-indigo-900 font-extrabold' : 'text-slate-705 group-hover/item:text-indigo-700'
                              }`} title={anexo.name}>{anexo.name}</p>
                              <p className="text-[10px] text-slate-400">{formatBytes(anexo.size)}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              onClick={() => setSelectedFile(anexo)}
                              title="Visualizar no painel"
                              className={`p-1.5 rounded-lg border shadow-xs transition cursor-pointer ${
                                isBeingPreviewed 
                                  ? 'bg-indigo-600 border-indigo-600 text-white' 
                                  : 'bg-white hover:bg-slate-50 text-slate-500 hover:text-indigo-600 border-slate-200'
                              }`}
                            >
                              <Eye size={13} />
                            </button>
                            <button
                              onClick={() => handleDownloadFile(anexo)}
                              title="Descarregar Documento"
                              className="p-1.5 bg-white hover:bg-slate-50 hover:text-indigo-600 text-slate-500 rounded-lg border border-slate-200 shadow-xs transition cursor-pointer"
                            >
                              <Download size={13} />
                            </button>
                            <button
                              onClick={() => handleRemoveFile(node.key, anexo.id!)}
                              title="Remover Documento"
                              className="p-1.5 bg-white hover:bg-red-50 hover:text-red-550 text-slate-400 rounded-lg border border-slate-200 shadow-xs transition cursor-pointer"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                        
                        <input 
                          type="text"
                          placeholder="Observações / Notas (opcional)"
                          value={anexo.notes || ''}
                          onChange={(e) => handleUpdateFileNotes(node.key, anexo.id!, e.target.value)}
                          className="w-full text-xs px-2.5 py-1 border border-slate-150 rounded-lg bg-white text-slate-800 placeholder-slate-400 focus:outline-hidden focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400 transition"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-405 italic flex items-center gap-1">
                <FileText size={11} className="text-slate-350" />
                Sem documentos associados.
              </div>
            )}

            <div className="flex items-center gap-2">
              <label 
                htmlFor={`upload-${node.key}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 hover:text-slate-800 text-slate-600 rounded-lg text-xs font-bold cursor-pointer transition active:scale-95 border border-slate-200"
              >
                <Plus size={12} className="text-indigo-600" />
                <span>Anexar Documento</span>
              </label>
              <input 
                id={`upload-${node.key}`}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => handleUpload(node.key, e.target.files)}
              />
            </div>
          </div>
        )}

        {/* Contextual actions for review and continue processing (only if no subParts actions to avoid clutter) */}
        {(!node.subParts || node.subParts.length === 0) && node.actions && node.actions.length > 0 && (
          <div className="mt-5 pt-4 border-t border-slate-155/60 flex flex-wrap gap-3">
            {node.actions.map((act, actIdx) => (
              <button
                key={actIdx}
                onClick={() => onResume(processo.id!, act.stepNumber, act.subStep)}
                className={`px-4 py-2.5 rounded-xl text-xs font-black transition duration-150 flex items-center gap-2 shadow-xs border cursor-pointer active:scale-95 ${
                  act.isReview 
                    ? 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200 hover:border-slate-300' 
                    : 'bg-indigo-600 hover:bg-indigo-750 text-white border-indigo-600 shadow-sm hover:shadow-md'
                }`}
              >
                <span>{act.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  const factosKeys = ['step1', 'preliminares_inspecao', 'decision_inspecao', 'decision'];
  const decisaoKeys = ['fase_decisao_csmj'];
  const revisaoKeys = ['revisao_decisoes_disciplinares'];
  const factosNodes = nodes.filter(node => factosKeys.includes(node.key));
  const decisaoNodes = nodes.filter(node => decisaoKeys.includes(node.key));
  const revisaoNodes = nodes.filter(node => revisaoKeys.includes(node.key));
  const instrucaoNodes = nodes.filter(node => !factosKeys.includes(node.key) && !decisaoKeys.includes(node.key) && !revisaoKeys.includes(node.key));

  const getNodePhase = (key: string): number => {
    if (['step1', 'preliminares_inspecao', 'decision_inspecao', 'decision'].includes(key)) {
      return 1;
    }
    if (key === 'pre_instrucao') {
      return 2;
    }
    if (key === 'diligencias_fase') {
      return 3;
    }
    if (key === 'conclusao_instrucao_fase') {
      return 4;
    }
    if (key === 'fase_decisao_csmj') {
      return 5;
    }
    if (key === 'revisao_decisoes_disciplinares') {
      return 6;
    }
    return 1; // Fallback
  };

  const getCompletionPercentage = () => {
    if (nodes.length === 0) return 0;
    
    let totalSteps = 0;
    let completedSteps = 0;
    
    const traverse = (items: any[]) => {
      items.forEach(item => {
        totalSteps++;
        if (item.completed) {
          completedSteps++;
        }
        if (item.subParts && item.subParts.length > 0) {
          traverse(item.subParts);
        }
      });
    };
    
    traverse(nodes);
    return totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0;
  };
  
  const completionPercentage = isProcessFindo ? 100 : getCompletionPercentage();

  const getPhaseStats = (phaseNum: number) => {
    let total = 0;
    let completed = 0;
    let isActive = false;
    
    const checkNode = (node: any) => {
      total++;
      if (node.completed) completed++;
      if (node.active) isActive = true;
      if (node.subParts && node.subParts.length > 0) {
        node.subParts.forEach(checkNode);
      }
    };
    
    if (phaseNum === 1) {
      factosNodes.forEach(checkNode);
    } else {
      let targetNode = null;
      if (phaseNum === 2) targetNode = instrucaoNodes.find(n => n.key === 'pre_instrucao');
      if (phaseNum === 3) targetNode = instrucaoNodes.find(n => n.key === 'diligencias_fase');
      if (phaseNum === 4) targetNode = instrucaoNodes.find(n => n.key === 'conclusao_instrucao_fase');
      if (phaseNum === 5) targetNode = decisaoNodes.find(n => n.key === 'fase_decisao_csmj');
      if (phaseNum === 6) targetNode = revisaoNodes.find(n => n.key === 'revisao_decisoes_disciplinares');
      
      if (targetNode) {
        checkNode(targetNode);
      }
    }
    
    return { total, completed, isActive };
  };

  const findActiveBottleneck = (): { title: string; description?: string; actions?: any[] } | null => {
    for (const node of nodes) {
      if (node.active) {
        if (node.subParts && node.subParts.length > 0) {
          const findActiveSub = (parts: SubPartItem[]): SubPartItem | null => {
            for (const p of parts) {
              if (p.active) {
                if (p.subParts && p.subParts.length > 0) {
                  const nested = findActiveSub(p.subParts);
                  if (nested) return nested;
                }
                return p;
              }
            }
            return null;
          };
          const activeSub = findActiveSub(node.subParts);
          if (activeSub) {
            return {
              title: activeSub.title,
              description: activeSub.description,
              actions: activeSub.actions
            };
          }
          // If no active subpart is found, skip this node and check the subsequent ones
          continue;
        }
        return {
          title: node.title,
          description: node.description,
          actions: node.actions
        };
      }
    }
    return null;
  };

  const bottleneck = findActiveBottleneck();

  const handleGeneralResume = () => {
    if (bottleneck?.actions && bottleneck.actions.length > 0) {
      onResume(processo.id!, bottleneck.actions[0].stepNumber, bottleneck.actions[0].subStep);
    } else {
      onResume(processo.id!);
    }
  };

  // Overarching stage calculation
  const getOverarchingStage = () => {
    let current = 1;
    let description = "Autuação de preâmbulo e consolidação dos factos.";
    
    if (processo.convocaoDecisao) {
      current = 4;
      description = "Processo julgado e deliberado em reunião do Plenário.";
    } else if (processo.conclusaoIndicios || processo.relatorioFinal) {
      current = 3;
      description = "Inquérito e instrução terminados, sob parecer do Departamento Legal.";
    } else if (processo.iniciarInstrucao) {
      current = 2;
      description = "Fase de inquirições, diligências e audiência contraditória.";
    }
    return { current, description };
  };

  const getCompletedAndPendingList = () => {
    const completed: string[] = [];
    const pending: string[] = [];

    completed.push(`Autuação e Instauração do Processo (Cód. #${processo.id})`);
    completed.push(`Via de conhecimento: ${processo.tipoFacto || 'Não especificado'}`);

    const isMediocre = processo.tipoFacto === 'Inspeção judicial' && (
      processo.detalheFacto === 'Classificação final de medíocre' ||
      (processo.detalheFacto && (processo.detalheFacto.includes('Medíocre') || processo.detalheFacto.includes('medíocre')))
    );

    if (isMediocre) {
      const m = (processo.mediocreFases || {}) as Record<string, boolean>;
      if (m.m1) completed.push("Participação de Classificação de Medíocre submetida"); else pending.push("Submissão de Participação de Classificação de Medíocre");
      if (m.m2) completed.push("Remetido ao Presidente do CSMJ"); else pending.push("Remessa ao Presidente do CSMJ");
      if (m.m3) completed.push("Proposta de Inquérito elaborada"); else pending.push("Elaboração de Proposta de Inquérito");
      if (m.m4) completed.push("Autuação e Distribuição efetuadas"); else pending.push("Autuação e Distribuição");
      if (m.m5) completed.push("Enviado para instrutor"); else pending.push("Envio ao instrutor");
      if (m.m6) completed.push("Início de instrução comunicado"); else pending.push("Comunicação de início de instrução");
      if (m.m7) completed.push("Diligências de instrução e inquéritos em curso"); else pending.push("Diligências de instrução");
      if (m.m8) completed.push("Relatório final de instrução"); else pending.push("Relatório final do instrutor");
      if (m.m9) completed.push("Apresentação de parecer do Departamento Legal"); else pending.push("Parecer do Departamento Legal");
      if (m.m10) completed.push("Deliberação oficial do Plenário"); else pending.push("Deliberação do Plenário");
      if (m.m11) completed.push("Notificação da deliberação"); else pending.push("Notificação da deliberação final");
    } else {
      if (processo.iniciarInstrucao === true) {
        completed.push("Decidida instauração de Processo Disciplinar");
        
        const i = (processo.instrucaoFases || {}) as Record<string, boolean>;
        if (i.i1) completed.push("Remetido para Departamento Legal para autuação"); else pending.push("Autuação pelo Departamento Legal");
        if (i.i2) completed.push("Enviado para o instrutor"); else pending.push("Envio ao instrutor");
        if (i.i3) completed.push("Comunicação de início de instrução efetuada"); else pending.push("Comunicação do início da instrução pelo instrutor");

        if (processo.conclusaoIndicios === 'existem') {
          completed.push("Conclusão de Instrução: Existem indícios de infração");
          if (processo.acusaoElaboracao) completed.push("Acusação escrita elaborada pelo instrutor"); else pending.push("Elaboração de acusação escrita");
          if (processo.acusaoEnviada) completed.push("Acusação enviada ao arguido"); else pending.push("Envio de acusação ao arguido");
          if (processo.acusaoConstituirDefesa) completed.push("Notificação para constituir defensor"); else pending.push("Constituição de defesa / mandatário");
          if (processo.acusaoApresentacaoDefesa) completed.push("Defesa escrita do arguido apresentada"); else pending.push("Apresentação de defesa escrita pelo arguido");
          if (processo.acusaoRelatorioFinal) completed.push("Relatório final com proposta de sanção elaborado"); else pending.push("Proposta de sanção e relatório final");
          if (processo.acusaoApresentacaoDL) completed.push("Relatório e processo remetidos ao Departamento Legal"); else pending.push("Envio do processo ao Departamento Legal");
        } else if (processo.conclusaoIndicios === 'nao_existem') {
          completed.push("Conclusão de Instrução: Não existem indícios (Proposta de arquivamento)");
          if (processo.relatorioFinal) completed.push("Relatório final de proposta de arquivamento elaborado"); else pending.push("Elaboração de proposta de arquivamento");
          if (processo.apresentacaoDL) completed.push("Remetido ao Departamento Legal"); else pending.push("Remessa ao Departamento Legal");
        } else {
          pending.push("Fase de instrução em curso (inquirições, testemunhas, contraditório)");
          pending.push("Decisão de existência de indícios de infração");
        }

        if (processo.faseSeguinteParecer) completed.push("Parecer técnico do Departamento Legal emitido");
        if (processo.convocaoDecisao === 'arquivamento') {
          completed.push("Deliberação do Plenário: Arquivamento do processo");
        } else if (processo.convocaoDecisao === 'sancoes') {
          completed.push(`Deliberação do Plenário: Aplicação de Sanção Disciplinar (${(processo.sancoesAplicadas && processo.sancoesAplicadas.length > 0) ? processo.sancoesAplicadas.join(', ') : 'Pendente'})`);
        } else if (processo.faseSeguinteConvocacao) {
          completed.push("Convocação e agendamento para Plenário efetuados");
          pending.push("Deliberação oficial do Plenário");
        } else if (processo.faseSeguinteParecer) {
          pending.push("Agendamento e convocação para Plenário");
        } else if (processo.relatorioFinal || processo.acusaoRelatorioFinal) {
          pending.push("Emissão de Parecer pelo Departamento Legal");
        }
      } else if (processo.iniciarInstrucao === false) {
        completed.push("Decidido o arquivamento liminar pelo Plenário");
      } else {
        pending.push("Decisão plenária sobre a instauração do processo disciplinar");
      }
    }

    if (processo.arquivado) {
      completed.push("Processo arquivado oficialmente");
    } else if (processo.comunicacaoArguido) {
      completed.push("Deliberação final notificada ao arguido");
      completed.push("Processo findo e arquivado administrativamente");
    } else if (processo.convocaoDecisao) {
      pending.push("Notificação da deliberação final ao arguido");
    }

    return { completed, pending };
  };

  const { current: activeStage, description: activeStageDesc } = getOverarchingStage();
  const { completed: completedList, pending: pendingList } = getCompletedAndPendingList();

  return (
    <div className="mx-auto w-full max-w-[90%] px-2 transition-all duration-300">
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
                  className={`px-4 py-2 text-white text-xs font-black rounded-xl transition cursor-pointer ${
                    confirmDialog.isDestructive ? 'bg-red-600 hover:bg-red-700' : 'bg-indigo-600 hover:bg-indigo-700'
                  }`}
                >
                  {confirmDialog.confirmText || 'Confirmar'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <div className={`grid grid-cols-1 ${activeFile ? 'lg:grid-cols-12 gap-6' : ''} items-stretch`}>
        
        {/* Main Timeline Card */}
        <div className={`w-full bg-white rounded-3xl shadow-xl border border-slate-200 p-6 sm:p-10 transition-all duration-300 ${
          activeFile ? 'lg:col-span-6 xl:col-span-6' : ''
        }`}>
          
          {/* Back & Actions header */}
          <div className="flex flex-wrap items-center justify-between gap-4 mb-8 pb-6 border-b border-slate-100">
            <button 
              onClick={onBack}
              className="flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-800 transition duration-150"
            >
              <ArrowLeft size={18} />
              Voltar para a lista
            </button>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={handleExportPDF}
                className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-black text-xs rounded-xl shadow-3xs border border-indigo-200 cursor-pointer transition active:scale-97 text-center flex items-center justify-center gap-1.5"
              >
                📄 Exportar Timeline
              </button>
              <button
                onClick={handleExportComplianceReport}
                className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-black text-xs rounded-xl shadow-3xs border border-emerald-200 cursor-pointer transition active:scale-97 text-center flex items-center justify-center gap-1.5"
              >
                📜 Relatório de Conformidade (PDF)
              </button>

              <span className={`px-3.5 py-1.5 rounded-full text-xs font-black uppercase tracking-wider border ${badge.classes}`}>
                {badge.text}
              </span>
              
              {!isProcessFindo && processo.status === 'draft' && (
                <button
                  onClick={handleGeneralResume}
                  className="px-5 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-bold text-xs rounded-xl shadow-md cursor-pointer flex items-center gap-1.5 transition active:scale-95"
                >
                  <RotateCcw size={14} className="animate-spin-slow" />
                  Continuar Tramitação
                </button>
              )}
            </div>
          </div>

          {/* OVERARCHING PROGRESS CHEVRONS / PIPELINE */}
          <div className="mb-8 bg-gradient-to-r from-slate-50 to-indigo-50/20 p-5 rounded-2xl border border-slate-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 border-b border-indigo-50/60 pb-3">
              <div>
                <span className="text-[10px] font-extrabold text-indigo-755 uppercase tracking-widest font-mono">Fase Processual Corrente</span>
                <p className="text-sm font-black text-slate-800 tracking-tight mt-0.5">{activeStageDesc}</p>
              </div>
              
              <div className="px-3 py-1 bg-white border border-slate-205 rounded-lg text-xs font-black text-indigo-700 w-fit shrink-0">
                Progresso Geral: {activeStage === 1 ? '25%' : activeStage === 2 ? '50%' : activeStage === 3 ? '75%' : '100%'}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              {[
                { step: 1, label: 'Abertura / Conhecimento', tag: 'Concluído' },
                { step: 2, label: 'Instrução do Processo', tag: 'Audiências' },
                { step: 3, label: 'Parecer do Dep. Legal', tag: 'Conformidade' },
                { step: 4, label: 'Deliberação do Plenário', tag: 'Acórdão Final' }
              ].map((item) => {
                const isPartDone = activeStage > item.step;
                const isPartActive = activeStage === item.step;
                return (
                  <div 
                    key={item.step} 
                    className={`flex items-center gap-3 p-3 rounded-xl border transition ${
                      isPartDone 
                        ? 'bg-emerald-50/60 border-emerald-150 text-emerald-800' 
                        : isPartActive 
                        ? 'bg-indigo-650 border-indigo-650 text-white shadow-sm ring-4 ring-indigo-50' 
                        : 'bg-white border-slate-200 text-slate-400'
                    }`}
                  >
                    <div className={`w-6 h-6 rounded-lg text-[10px] font-black flex items-center justify-center shrink-0 border ${
                      isPartDone ? 'bg-emerald-500 text-white border-emerald-500' :
                      isPartActive ? 'bg-white text-indigo-700 border-white' :
                      'bg-slate-50 text-slate-400 border-slate-250'
                    }`}>
                      {isPartDone ? '✓' : item.step}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className={`text-[11px] font-black leading-tight break-words ${isPartActive ? 'text-white' : 'text-slate-800'}`}>{item.label}</p>
                      <p className={`text-[9px] font-medium leading-none mt-1 ${isPartActive ? 'text-indigo-150' : isPartDone ? 'text-emerald-600' : 'text-slate-400'}`}>{item.tag}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Defendant Details Panel */}
          <div className="bg-slate-50 border border-slate-100 rounded-2xl p-6 mb-8 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-6 gap-6 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                <User size={20} />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Arguido</p>
                <p className="text-base font-black text-slate-800 mt-0.5">{processo.nomeArguido}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                <FileText size={20} />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">N.º do Processo</p>
                <p className="text-base font-mono font-bold text-indigo-700 mt-0.5">{processo.numeroProcesso || '-'}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                <Calendar size={20} />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Data do Processo</p>
                <p className="text-base font-mono font-bold text-slate-800 mt-0.5">{processo.dataProcesso ? new Date(processo.dataProcesso).toLocaleDateString('pt-PT') : 'Não indicada'}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                <Hash size={20} />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">NUIT</p>
                <p className="text-base font-mono font-bold text-slate-800 mt-0.5">{processo.nuitArguido || 'N/A'}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                <Building size={20} />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Tribunal / Entidade</p>
                <p className="text-base font-black text-slate-800 mt-0.5">{processo.tribunal || 'Não indicado'}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                <User size={20} />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Instrutor Responsável</p>
                <p className="text-base font-black text-slate-800 mt-0.5">{processo.instrutorNome || 'Não atribuído'}</p>
              </div>
            </div>
          </div>

          {/* PAINEL DE LEITURA & RESUMO EXECUTIVO DO PROCESSO */}
          <div className="mb-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {/* CARD 1: ESTADO GLOBAL & PROGRESSO */}
            <div className="bg-gradient-to-br from-slate-50 to-slate-100/50 p-5 rounded-2xl border border-slate-200 flex flex-col justify-between shadow-3xs">
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Estado Global</span>
                  <span className="text-[10px] font-black uppercase bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-md border border-indigo-150 font-mono">
                    {completionPercentage}% Concluído
                  </span>
                </div>
                <h4 className="text-sm font-black text-slate-800 tracking-tight leading-snug">
                  {badge.text}
                </h4>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed font-semibold">
                  {isProcessFindo 
                    ? "A tramitação deste processo foi concluída com sucesso. Todas as etapas e deliberações estão finalizadas."
                    : "A tramitação geral do processo encontra-se a decorrer conforme os prazos legais regulamentares."}
                </p>
              </div>
              
              <div className="mt-4">
                {/* Modern visual progress bar */}
                <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                  <div 
                    className="bg-indigo-600 h-full rounded-full transition-all duration-500" 
                    style={{ width: `${completionPercentage}%` }}
                  />
                </div>
                <p className="text-[10px] text-slate-400 font-bold mt-1.5 text-right">
                  {nodes.filter(n => n.completed).length} de {nodes.length} etapas macro concluídas
                </p>
              </div>
            </div>

            {/* CARD 2: PRÓXIMO PASSO PRIORITÁRIO (GARGALO) */}
            <div className={`p-5 rounded-2xl border flex flex-col justify-between shadow-3xs ${isProcessFindo ? 'bg-slate-50 border-slate-200' : 'bg-indigo-50/20 border-indigo-100'}`}>
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className={`text-[10px] font-black uppercase tracking-wider flex items-center gap-1 ${isProcessFindo ? 'text-slate-500' : 'text-indigo-600'}`}>
                    <span className={`w-2 h-2 rounded-full ${isProcessFindo ? 'bg-emerald-500' : 'bg-indigo-650 animate-pulse'}`} />
                    {isProcessFindo ? 'Estado de Tramitação' : 'Próxima Ação Pendente'}
                  </span>
                </div>
                {isProcessFindo ? (
                  <>
                    <h4 className="text-xs font-black text-slate-800 tracking-tight leading-snug uppercase">
                      ✅ Processo Findo
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-1 leading-relaxed font-semibold">
                      Todos os trâmites, deliberações e comunicações foram finalizados e devidamente registados.
                    </p>
                  </>
                ) : bottleneck ? (
                  <>
                    <h4 className="text-xs font-black text-indigo-950 tracking-tight leading-snug uppercase">
                      {bottleneck.title}
                    </h4>
                    {bottleneck.description && (
                      <p className="text-[11px] text-slate-550 mt-1 leading-relaxed font-semibold line-clamp-2">
                        {bottleneck.description}
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <h4 className="text-xs font-black text-slate-700 tracking-tight leading-snug">
                      ✅ Todos os Trâmites Concluídos
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-1 leading-relaxed font-semibold">
                      Não há nenhuma ação prioritária pendente para este processo.
                    </p>
                  </>
                )}
              </div>

              {!isProcessFindo && (
                <>
                  {bottleneck?.actions && bottleneck.actions.length > 0 ? (
                    <div className="mt-3.5 pt-2 border-t border-indigo-100/60">
                      {bottleneck.actions.slice(0, 1).map((act, actIdx) => (
                        <button
                          key={actIdx}
                          onClick={() => onResume(processo.id!, act.stepNumber, act.subStep)}
                          className="w-full py-2 bg-indigo-600 hover:bg-indigo-755 text-white font-black text-xs rounded-xl shadow-xs transition duration-150 active:scale-97 cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <Play size={11} fill="currentColor" />
                          <span>{act.label}</span>
                        </button>
                      ))}
                    </div>
                  ) : processo.status === 'draft' ? (
                    <div className="mt-3.5 pt-2 border-t border-indigo-100/60">
                      <button
                        onClick={handleGeneralResume}
                        className="w-full py-2 bg-indigo-600 hover:bg-indigo-755 text-white font-black text-xs rounded-xl shadow-xs transition duration-150 active:scale-97 cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <RotateCcw size={11} />
                        <span>Continuar Tramitação</span>
                      </button>
                    </div>
                  ) : (
                    <div className="text-[10px] text-slate-400 italic mt-4 font-semibold">
                      Aguardando movimentação legal...
                    </div>
                  )}
                </>
              )}
            </div>

            {/* CARD 3: LEGENDA & GUIA DE INTERPRETAÇÃO */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 flex flex-col justify-between shadow-3xs">
              <div>
                <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block mb-3">
                  Legenda & Cores
                </span>
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0 border border-emerald-600 shadow-3xs" />
                    <div>
                      <p className="text-[11px] font-black text-slate-750 leading-none">Concluído</p>
                      <p className="text-[9px] text-slate-400 font-bold leading-none mt-0.5">Trâmite instruído e comprovado.</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-indigo-650 shrink-0 border border-indigo-700 shadow-3xs animate-pulse" />
                    <div>
                      <p className="text-[11px] font-black text-slate-750 leading-none">Em Curso / Ativo</p>
                      <p className="text-[9px] text-slate-400 font-bold leading-none mt-0.5">Próxima ação requerida ou pendente.</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-white border border-slate-350 shrink-0 shadow-3xs" />
                    <div>
                      <p className="text-[11px] font-black text-slate-500 leading-none">Pendente / Planeado</p>
                      <p className="text-[9px] text-slate-400 font-bold leading-none mt-0.5">Etapas subsequentes na lei.</p>
                    </div>
                  </div>
                </div>
              </div>
              
              <div className="text-[9px] text-slate-400 font-extrabold mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
                <span>Total de Anexos: {Object.values(processo.anexos || {}).flat().length}</span>
                <span>Portal de Processos Disciplinares</span>
              </div>
            </div>
          </div>

          {/* NEW: Collapsible detailed accomplished/pending actions panel */}
          <div className="mb-8 bg-indigo-50/20 border border-indigo-100 rounded-2xl p-5 shadow-3xs">
            <div 
              className="flex items-center justify-between cursor-pointer select-none" 
              onClick={() => setShowDetailedSummary(!showDetailedSummary)}
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-indigo-600 text-white rounded-xl flex items-center justify-center font-black text-base shadow-xs">
                  ★
                </div>
                <div>
                  <h4 className="text-sm font-black text-slate-800 tracking-tight">O que já foi feito vs. O que falta fazer</h4>
                  <p className="text-[10px] text-slate-400 font-bold">Resumo executivo dinâmico e consolidado de toda a tramitação legal deste processo</p>
                </div>
              </div>
              <button 
                type="button"
                className="text-xs font-black text-indigo-700 bg-indigo-50 border border-indigo-150 px-3 py-1.5 rounded-xl hover:bg-indigo-100 transition"
              >
                {showDetailedSummary ? 'Ocultar Detalhes' : 'Visualizar Detalhes'}
              </button>
            </div>
            
            {showDetailedSummary && (
              <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-indigo-100/60 text-xs">
                {/* Coluna da esquerda: Concluídos */}
                <div className="space-y-3">
                  <h5 className="font-black text-emerald-800 uppercase tracking-widest text-[10px] flex items-center gap-1.5 pb-2 border-b border-emerald-100">
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-[10px] text-white">✓</span>
                    Atos Praticados / Concluídos ({completedList.length})
                  </h5>
                  {completedList.length === 0 ? (
                    <p className="text-slate-400 italic font-semibold">Nenhum ato praticado até ao momento.</p>
                  ) : (
                    <ul className="space-y-2 max-h-64 overflow-y-auto pr-1">
                      {completedList.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2.5 text-[11px] leading-relaxed text-slate-700 font-semibold bg-emerald-50/30 p-2.5 border border-emerald-100 rounded-xl">
                          <span className="text-emerald-600 shrink-0 select-none">✔</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Coluna da direita: Pendentes */}
                <div className="space-y-3">
                  <h5 className="font-black text-amber-800 uppercase tracking-widest text-[10px] flex items-center gap-1.5 pb-2 border-b border-amber-100">
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-[10px] text-white">⏳</span>
                    Atos Pendentes / Próximos Passos ({pendingList.length})
                  </h5>
                  {pendingList.length === 0 ? (
                    <p className="text-emerald-700 font-black flex items-center gap-2 bg-green-50 p-3 border border-green-200 rounded-xl">
                      <span>🎉</span>
                      <span>Todos os trâmites legais foram concluídos com sucesso! Processo Findo.</span>
                    </p>
                  ) : (
                    <ul className="space-y-2 max-h-64 overflow-y-auto pr-1">
                      {pendingList.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2.5 text-[11px] leading-relaxed text-slate-700 font-semibold bg-amber-50/30 p-2.5 border border-amber-100 rounded-xl">
                          <span className="text-amber-600 shrink-0 select-none">●</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* BARRA DE NAVEGAÇÃO POR ABAS DAS FASES */}
          <div className="mb-8">
            <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block mb-2.5">
              Filtrar por Fase Processual:
            </span>
            <div className={`grid ${processo.revisaoAtiva ? 'grid-cols-2 sm:grid-cols-4 md:grid-cols-7' : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-6'} gap-2 bg-slate-100 p-1.5 rounded-2xl border border-slate-200 shadow-3xs`}>
              {[
                { id: 'all', label: 'Todos os Passos', number: null },
                { id: 1, label: 'Fase 1: Factos', number: 1, icon: '🟢' },
                { id: 2, label: 'Fase 2: Instalação', number: 2, icon: '🟡' },
                { id: 3, label: 'Fase 3: Provas', number: 3, icon: '⚪' },
                { id: 4, label: 'Fase 4: Conclusão', number: 4, icon: '⚪' },
                { id: 5, label: 'Fase 5: Decisão', number: 5, icon: '⚪' },
              ].concat(processo.revisaoAtiva ? [{ id: 6, label: 'Fase 6: Revisão', number: 6, icon: '⚪' }] : []).map((tab) => {
                const isSelected = selectedPhaseTab === tab.id;
                
                // Calculate numbers
                let statBadge = '';
                if (tab.number !== null) {
                  const stats = getPhaseStats(tab.number);
                  statBadge = ` (${stats.completed}/${stats.total})`;
                  if (stats.isActive && tab.id !== 'all') {
                    tab.icon = '🔵'; // Pulse active style
                  } else if (stats.completed === stats.total && tab.id !== 'all') {
                    tab.icon = '🟢';
                  } else if (tab.id !== 'all') {
                    tab.icon = '⚪';
                  }
                }

                return (
                  <button
                    key={tab.id}
                    onClick={() => setSelectedPhaseTab(tab.id as any)}
                    className={`px-3 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer text-center flex flex-col sm:flex-row items-center justify-center gap-1 md:gap-1.5 ${
                      isSelected
                        ? 'bg-white text-indigo-700 shadow-sm border border-slate-200'
                        : 'text-slate-500 hover:text-slate-800 hover:bg-white/40'
                    }`}
                  >
                    <span className="text-[10px] shrink-0">
                      {tab.id === 'all' ? '📋' : tab.icon}
                    </span>
                    <span className="truncate leading-none">
                      {tab.label}
                      <span className="text-[9px] font-bold text-slate-400 block sm:inline mt-0.5 sm:mt-0">
                        {statBadge}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Timeline core */}
          <h3 className="text-xl font-black text-slate-800 mb-6 tracking-tight flex items-center gap-2">
            <Calendar size={20} className="text-indigo-600" />
            Histórico e Passos Realizados
          </h3>

          <div className="space-y-6">
              {/* Controls to expand/collapse chapters */}
              <div className="bg-slate-50 border border-slate-200 p-4 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-4 shadow-3xs mb-4">
                <div className="flex items-center gap-2">
                  <Calendar size={16} className="text-indigo-600 shrink-0" />
                  <span className="text-xs font-black uppercase text-slate-600 tracking-wider">
                    Filtro Capítulos Timeline:
                  </span>
                </div>
                <div className={`grid ${processo.revisaoAtiva ? 'grid-cols-2 lg:grid-cols-5' : 'grid-cols-2 lg:grid-cols-4'} gap-2 w-full md:w-auto`}>
                  <button
                    onClick={() => {
                      setExpandFactos(true);
                      setExpandInstrucao(false);
                      setExpandDecisao(false);
                      setExpandRevisao(false);
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-black transition duration-150 cursor-pointer shadow-3xs active:scale-97 border text-center ${
                      expandFactos && !expandInstrucao && !expandDecisao && !expandRevisao
                        ? 'bg-indigo-600 text-white border-indigo-650 shadow-sm'
                        : 'bg-white hover:bg-slate-50 text-slate-650 border-slate-200'
                    }`}
                  >
                    Conhecimento dos Factos
                  </button>
                  
                  <button
                    onClick={() => {
                      setExpandFactos(false);
                      setExpandInstrucao(true);
                      setExpandDecisao(false);
                      setExpandRevisao(false);
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-black transition duration-150 cursor-pointer shadow-3xs active:scale-97 border text-center ${
                      !expandFactos && expandInstrucao && !expandDecisao && !expandRevisao
                        ? 'bg-indigo-600 text-white border-indigo-650 shadow-sm'
                        : 'bg-white hover:bg-slate-50 text-slate-650 border-slate-200'
                    }`}
                  >
                    Fase de Instrução
                  </button>

                  <button
                    onClick={() => {
                      setExpandFactos(false);
                      setExpandInstrucao(false);
                      setExpandDecisao(true);
                      setExpandRevisao(false);
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-black transition duration-150 cursor-pointer shadow-3xs active:scale-97 border text-center ${
                      !expandFactos && !expandInstrucao && expandDecisao && !expandRevisao
                        ? 'bg-indigo-600 text-white border-indigo-650 shadow-sm'
                        : 'bg-white hover:bg-slate-50 text-slate-650 border-slate-200'
                    }`}
                  >
                    Fase de Decisão
                  </button>

                  {processo.revisaoAtiva && (
                    <button
                      onClick={() => {
                        setExpandFactos(false);
                        setExpandInstrucao(false);
                        setExpandDecisao(false);
                        setExpandRevisao(true);
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-black transition duration-150 cursor-pointer shadow-3xs active:scale-97 border text-center ${
                        !expandFactos && !expandInstrucao && !expandDecisao && expandRevisao
                          ? 'bg-indigo-600 text-white border-indigo-650 shadow-sm'
                          : 'bg-white hover:bg-slate-50 text-slate-650 border-slate-200'
                      }`}
                    >
                      Revisão
                    </button>
                  )}

                  <button
                    onClick={() => {
                      setExpandFactos(true);
                      setExpandInstrucao(true);
                      setExpandDecisao(true);
                      setExpandRevisao(true);
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-black transition duration-150 cursor-pointer shadow-3xs active:scale-97 border text-center ${
                      expandFactos && expandInstrucao && expandDecisao && expandRevisao
                        ? 'bg-indigo-600 text-white border-indigo-650 shadow-sm'
                        : 'bg-white hover:bg-slate-50 text-slate-650 border-slate-200'
                    }`}
                  >
                    Expandir Todos
                  </button>
                </div>
              </div>

              {/* Master hierarchy expansion controls */}
              <div className="bg-slate-50/60 border border-slate-200 p-4 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-4 shadow-3xs mb-4">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black uppercase text-slate-600 tracking-wider">
                    Visualização de Subníveis:
                  </span>
                </div>
                <div className="flex items-center gap-2 w-full md:w-auto">
                  <button
                    onClick={handleExpandAll}
                    className="flex-1 md:flex-initial px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 font-extrabold text-xs rounded-xl shadow-3xs border border-slate-200 cursor-pointer transition active:scale-97 text-center"
                  >
                    📂 Expandir Todos os Subníveis
                  </button>
                  <button
                    onClick={handleCollapseAll}
                    className="flex-1 md:flex-initial px-4 py-2 bg-white hover:bg-rose-50 text-rose-600 font-extrabold text-xs rounded-xl shadow-3xs border border-slate-200 hover:border-rose-200 cursor-pointer transition active:scale-97 text-center"
                  >
                    📁 Contrair Todos os Subníveis
                  </button>
                  <button
                    onClick={handleExportPDF}
                    className="flex-1 md:flex-initial px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-black text-xs rounded-xl shadow-3xs border border-indigo-200 cursor-pointer transition active:scale-97 text-center flex items-center justify-center gap-1.5"
                  >
                    📄 Exportar Timeline para PDF
                  </button>
                  <button
                    onClick={handleExportComplianceReport}
                    className="flex-1 md:flex-initial px-4 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-black text-xs rounded-xl shadow-3xs border border-emerald-200 cursor-pointer transition active:scale-97 text-center flex items-center justify-center gap-1.5"
                  >
                    📜 Relatório de Conformidade (PDF)
                  </button>
                </div>
              </div>

              <div className="space-y-6">
                {/* CHAPTER I: CONHECIMENTO DOS FACTOS */}
                {(selectedPhaseTab === 'all' || selectedPhaseTab === 1) && (
                  <div className="bg-slate-50/50 border border-slate-200/80 rounded-2xl p-4 sm:p-5 transition">
                    <div 
                      onClick={() => setExpandFactos(!expandFactos)}
                      className="flex items-center justify-between cursor-pointer group"
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all shadow-3xs border ${
                          expandFactos ? 'bg-indigo-600 text-white border-indigo-700' : 'bg-slate-200 text-slate-500 border-slate-300'
                        }`}>
                          <span className="text-xs font-black font-mono">I</span>
                        </div>
                        <div>
                          <h4 className="text-sm sm:text-base font-black text-slate-800 uppercase tracking-wide group-hover:text-indigo-600 transition flex items-center gap-1.5 leading-tight">
                            Capítulo I: Conhecimento dos Factos
                          </h4>
                          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-0.5">
                            {factosNodes.length} {factosNodes.length === 1 ? 'passo' : 'passos'} • {factosNodes.every(n => n.completed) ? '🟢 Concluído' : '🟡 Em curso'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-black text-indigo-600 group-hover:text-indigo-750 transition hidden sm:inline">
                          {expandFactos ? 'Contrair' : 'Expandir'}
                        </span>
                        <span className="text-sm font-bold text-indigo-500">
                          {expandFactos ? '▴' : '▾'}
                        </span>
                      </div>
                    </div>

                    {expandFactos && (
                      <div className="relative border-l-2 border-slate-150 pl-5 ml-4.5 mt-6 space-y-8">
                        {factosNodes.map((node, i) => {
                          const isDone = node.completed;
                          const isActive = node.active;

                          return (
                            <motion.div 
                              key={`${node.key}-${i}`}
                              initial={{ opacity: 0, x: -5 }} 
                              animate={{ opacity: 1, x: 0 }} 
                              transition={{ delay: i * 0.05 }} 
                              className="relative"
                            >
                              {/* Vertical timeline status icon */}
                              <span className={`absolute -left-[33px] top-1.5 flex items-center justify-center rounded-full w-7 h-7 ring-4 ring-slate-50 ${
                                isDone 
                                  ? 'bg-green-600 text-white' 
                                  : isActive 
                                  ? 'bg-indigo-600 text-white animate-pulse' 
                                  : 'bg-slate-200 text-slate-400'
                              }`}>
                                {isDone ? (
                                  <CheckCircle2 size={15} />
                                ) : isActive ? (
                                  <Play size={11} fill="currentColor" />
                                ) : (
                                  <Clock size={13} />
                                )}
                              </span>

                              {renderNodeCard(node)}
                            </motion.div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* CHAPTER II: FASE DA INSTRUÇÃO */}
                {(selectedPhaseTab === 'all' || selectedPhaseTab !== 1) && (
                  <div className="bg-slate-50/50 border border-slate-200/80 rounded-2xl p-4 sm:p-5 transition">
                    <div 
                      onClick={() => setExpandInstrucao(!expandInstrucao)}
                      className="flex items-center justify-between cursor-pointer group"
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all shadow-3xs border ${
                          expandInstrucao ? 'bg-indigo-600 text-white border-indigo-700' : 'bg-slate-200 text-slate-500 border-slate-300'
                        }`}>
                          <span className="text-xs font-black font-mono">II</span>
                        </div>
                        <div>
                          <h4 className="text-sm sm:text-base font-black text-slate-800 uppercase tracking-wide group-hover:text-indigo-600 transition leading-tight">
                            Capítulo II: Fase da Instrução
                          </h4>
                          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-0.5">
                            {instrucaoNodes.length} {instrucaoNodes.length === 1 ? 'passo' : 'passos'} • {instrucaoNodes.length === 0 ? '🔘 Não Iniciado' : instrucaoNodes.every(n => n.completed) ? '🟢 Concluído' : '🟡 Em curso'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-black text-indigo-600 group-hover:text-indigo-750 transition hidden sm:inline">
                          {expandInstrucao ? 'Contrair' : 'Expandir'}
                        </span>
                        <span className="text-sm font-bold text-indigo-500">
                          {expandInstrucao ? '▴' : '▾'}
                        </span>
                      </div>
                    </div>

                    {expandInstrucao && (
                      instrucaoNodes.length === 0 ? (
                        <div className="mt-4 p-5 bg-white border border-slate-200 border-dashed rounded-xl text-center text-slate-400 text-xs font-medium">
                          A fase de instrução ainda não foi aberta para este processo disciplinar. Conclua os trâmites iniciais do Capítulo I para habilitá-la.
                        </div>
                      ) : (
                        <div className="relative border-l-2 border-slate-150 pl-5 ml-4.5 mt-6 space-y-8">
                          {(selectedPhaseTab === 'all' 
                            ? instrucaoNodes 
                            : selectedPhaseTab === 2 
                            ? instrucaoNodes.filter(n => n.key === 'pre_instrucao')
                            : selectedPhaseTab === 3
                            ? instrucaoNodes.filter(n => n.key === 'diligencias_fase')
                            : instrucaoNodes.filter(n => n.key === 'conclusao_instrucao_fase')
                          ).map((node, i) => {
                            const isDone = node.completed;
                            const isActive = node.active;

                            return (
                              <motion.div 
                                key={`${node.key}-${i}`}
                                initial={{ opacity: 0, x: -5 }} 
                                animate={{ opacity: 1, x: 0 }} 
                                transition={{ delay: i * 0.05 }} 
                                className="relative"
                              >
                                {/* Vertical timeline status icon */}
                                <span className={`absolute -left-[33px] top-1.5 flex items-center justify-center rounded-full w-7 h-7 ring-4 ring-slate-50 ${
                                  isDone 
                                    ? 'bg-green-600 text-white' 
                                    : isActive 
                                    ? 'bg-indigo-600 text-white animate-pulse' 
                                    : 'bg-slate-200 text-slate-400'
                                }`}>
                                  {isDone ? (
                                    <CheckCircle2 size={15} />
                                  ) : isActive ? (
                                    <Play size={11} fill="currentColor" />
                                  ) : (
                                    <Clock size={13} />
                                  )}
                                </span>

                                {renderNodeCard(node)}
                              </motion.div>
                            );
                          })}
                        </div>
                      )
                    )}
                  </div>
                )}

                {/* CHAPTER III: FASE DA DECISÃO */}
                {(selectedPhaseTab === 'all' || selectedPhaseTab === 5) && (
                  <div className="bg-slate-50/50 border border-slate-200/80 rounded-2xl p-4 sm:p-5 transition mt-6">
                    <div 
                      onClick={() => setExpandDecisao(!expandDecisao)}
                      className="flex items-center justify-between cursor-pointer group"
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all shadow-3xs border ${
                          expandDecisao ? 'bg-indigo-600 text-white border-indigo-700' : 'bg-slate-200 text-slate-500 border-slate-300'
                        }`}>
                          <span className="text-xs font-black font-mono">III</span>
                        </div>
                        <div>
                          <h4 className="text-sm sm:text-base font-black text-slate-800 uppercase tracking-wide group-hover:text-indigo-600 transition leading-tight">
                            Capítulo III: Fase da Decisão
                          </h4>
                          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-0.5">
                            {decisaoNodes.length} {decisaoNodes.length === 1 ? 'passo' : 'passos'} • {decisaoNodes.length === 0 ? '🔘 Não Iniciado' : decisaoNodes.every(n => n.completed) ? '🟢 Concluído' : '🟡 Em curso'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-black text-indigo-600 group-hover:text-indigo-750 transition hidden sm:inline">
                          {expandDecisao ? 'Contrair' : 'Expandir'}
                        </span>
                        <span className="text-sm font-bold text-indigo-500">
                          {expandDecisao ? '▴' : '▾'}
                        </span>
                      </div>
                    </div>

                    {expandDecisao && (
                      decisaoNodes.length === 0 ? (
                        <div className="mt-4 p-5 bg-white border border-slate-200 border-dashed rounded-xl text-center text-slate-400 text-xs font-medium">
                          A fase de decisão ainda não foi aberta para este processo disciplinar. Conclua a instrução para habilitá-la.
                        </div>
                      ) : (
                        <div className="relative border-l-2 border-slate-150 pl-5 ml-4.5 mt-6 space-y-8">
                          {decisaoNodes.map((node, i) => {
                            const isDone = node.completed;
                            const isActive = node.active;

                            return (
                              <motion.div 
                                key={`${node.key}-${i}`}
                                initial={{ opacity: 0, x: -5 }} 
                                animate={{ opacity: 1, x: 0 }} 
                                transition={{ delay: i * 0.05 }} 
                                className="relative"
                              >
                                {/* Vertical timeline status icon */}
                                <span className={`absolute -left-[33px] top-1.5 flex items-center justify-center rounded-full w-7 h-7 ring-4 ring-slate-50 ${
                                  isDone 
                                    ? 'bg-green-600 text-white' 
                                    : isActive 
                                    ? 'bg-indigo-600 text-white animate-pulse' 
                                    : 'bg-slate-200 text-slate-400'
                                }`}>
                                  {isDone ? (
                                    <CheckCircle2 size={15} />
                                  ) : isActive ? (
                                    <Play size={11} fill="currentColor" />
                                  ) : (
                                    <Clock size={13} />
                                  )}
                                </span>

                                {renderNodeCard(node)}
                              </motion.div>
                            );
                          })}
                        </div>
                      )
                    )}
                  </div>
                )}

                {/* CHAPTER IV: REVISÃO */}
                {processo.revisaoAtiva && (selectedPhaseTab === 'all' || selectedPhaseTab === 6) && (
                  <div className="bg-slate-50/50 border border-slate-200/80 rounded-2xl p-4 sm:p-5 transition mt-6">
                    <div 
                      onClick={() => setExpandRevisao(!expandRevisao)}
                      className="flex items-center justify-between cursor-pointer group"
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all shadow-3xs border ${
                          expandRevisao ? 'bg-indigo-600 text-white border-indigo-700' : 'bg-slate-200 text-slate-500 border-slate-300'
                        }`}>
                          <span className="text-xs font-black font-mono">IV</span>
                        </div>
                        <div>
                          <h4 className="text-sm sm:text-base font-black text-slate-800 uppercase tracking-wide group-hover:text-indigo-600 transition leading-tight">
                            Capítulo IV: Revisão das Decisões Disciplinares
                          </h4>
                          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-0.5">
                            {revisaoNodes.length} {revisaoNodes.length === 1 ? 'passo' : 'passos'} • {revisaoNodes.length === 0 ? '🔘 Não Iniciado' : revisaoNodes.every(n => n.completed) ? '🟢 Concluído' : '🟡 Em curso'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-black text-indigo-600 group-hover:text-indigo-750 transition hidden sm:inline">
                          {expandRevisao ? 'Contrair' : 'Expandir'}
                        </span>
                        <span className="text-sm font-bold text-indigo-500">
                          {expandRevisao ? '▴' : '▾'}
                        </span>
                      </div>
                    </div>

                    {expandRevisao && (
                      revisaoNodes.length === 0 ? (
                        <div className="mt-4 p-5 bg-white border border-slate-200 border-dashed rounded-xl text-center text-slate-400 text-xs font-medium">
                          Nenhuma revisão ativa.
                        </div>
                      ) : (
                        <div className="relative border-l-2 border-slate-150 pl-5 ml-4.5 mt-6 space-y-8">
                          {revisaoNodes.map((node, i) => {
                            const isDone = node.completed;
                            const isActive = node.active;

                            return (
                              <motion.div 
                                key={`${node.key}-${i}`}
                                initial={{ opacity: 0, x: -5 }} 
                                animate={{ opacity: 1, x: 0 }} 
                                transition={{ delay: i * 0.05 }} 
                                className="relative"
                              >
                                {/* Vertical timeline status icon */}
                                <span className={`absolute -left-[33px] top-1.5 flex items-center justify-center rounded-full w-7 h-7 ring-4 ring-slate-50 ${
                                  node.key === 'revisao_decisoes_disciplinares' && processo.revisaoArquivada
                                    ? 'bg-red-650 text-white'
                                    : isDone 
                                    ? 'bg-green-600 text-white' 
                                    : isActive 
                                    ? 'bg-indigo-600 text-white animate-pulse' 
                                    : 'bg-slate-200 text-slate-400'
                                }`}>
                                  {node.key === 'revisao_decisoes_disciplinares' && processo.revisaoArquivada ? (
                                    <AlertCircle size={15} />
                                  ) : isDone ? (
                                    <CheckCircle2 size={15} />
                                  ) : isActive ? (
                                    <Play size={11} fill="currentColor" />
                                  ) : (
                                    <Clock size={13} />
                                  )}
                                </span>

                                {renderNodeCard(node)}
                              </motion.div>
                            );
                          })}
                        </div>
                      )
                    )}
                  </div>
                )}
              </div>
            </div>

          {/* Bottom status message */}
          {processo.arquivado && (
            <div className="mt-8 p-6 bg-red-50 border border-red-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-red-800">
              <div className="flex items-center gap-4">
                <AlertCircle size={24} className="shrink-0 text-red-600" />
                <div>
                  <h4 className="font-black text-base text-red-900">Processo Declarado como Arquivado</h4>
                  <p className="text-sm mt-0.5">Esse processo disciplinar foi encerrado administrativamente devido às deliberações documentadas acima.</p>
                </div>
              </div>
              {!processo.revisaoAtiva && (
                <button
                  onClick={() => {
                    if (onUpdateProcess) {
                      onUpdateProcess({
                        ...processo,
                        revisaoAtiva: true,
                        revisaoArquivada: false,
                        updatedAt: Date.now()
                      });
                    }
                  }}
                  className="px-4 py-2.5 bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl text-xs font-black transition shadow-xs cursor-pointer shrink-0 flex items-center gap-1.5"
                >
                  <Scale size={13} />
                  <span>Revisão das decisões disciplinares</span>
                </button>
              )}
            </div>
          )}

          {processo.comunicacaoArguido && !processo.arquivado && (
            <div className="mt-8 p-6 bg-emerald-50 border border-emerald-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-emerald-850">
              <div className="flex items-center gap-4">
                <CheckCircle2 size={24} className="shrink-0 text-emerald-600" />
                <div>
                  <h4 className="font-black text-base text-emerald-950">Processo Terminado (Sanções Aplicadas)</h4>
                  <p className="text-sm mt-0.5">A fase final de tramitação foi concluída com a notificação e comunicação oficial da deliberação ao arguido.</p>
                </div>
              </div>
              {!processo.revisaoAtiva && (
                <button
                  onClick={() => {
                    if (onUpdateProcess) {
                      onUpdateProcess({
                        ...processo,
                        revisaoAtiva: true,
                        revisaoArquivada: false,
                        updatedAt: Date.now()
                      });
                    }
                  }}
                  className="px-4 py-2.5 bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl text-xs font-black transition shadow-xs cursor-pointer shrink-0 flex items-center gap-1.5"
                >
                  <Scale size={13} />
                  <span>Revisão das decisões disciplinares</span>
                </button>
              )}
            </div>
          )}

          {processo.iniciarInstrucao && !processo.comunicacaoArguido && !processo.arquivado && !processo.revisaoAtiva && (
            processo.conclusaoIndicios ? (
              <div className="mt-8 p-6 bg-indigo-50 border border-indigo-200 rounded-2xl flex items-center gap-4 text-indigo-800">
                <CheckCircle2 size={24} className="shrink-0 text-indigo-600" />
                <div>
                  <h4 className="font-black text-base text-indigo-950">Atualmente em Fase de Decisão Ativa</h4>
                  <p className="text-sm mt-0.5">A instrução do processo foi concluída. O processo encontra-se atualmente em julgamento e deliberação pelo Plenário.</p>
                </div>
              </div>
            ) : (
              <div className="mt-8 p-6 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-4 text-emerald-800">
                <CheckCircle2 size={24} className="shrink-0 text-emerald-600" />
                <div>
                  <h4 className="font-black text-base text-emerald-950">Atualmente em Fase de Instrução Ativa</h4>
                  <p className="text-sm mt-0.5">Instrução oficialmente iniciada. O instrutor está a conduzir as averiguações, audições e consolidação probatória.</p>
                </div>
              </div>
            )
          )}
        </div>

        {/* Dynamic side panel for document visualization */}
        {activeFile && (
          <div className="lg:col-span-6 bg-white rounded-3xl shadow-xl border border-slate-200 p-6 flex flex-col h-[calc(100vh-120px)] min-h-[550px] lg:sticky lg:top-8 overflow-hidden">
            {/* Header of preview panel */}
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-150 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 bg-indigo-50 text-indigo-700 rounded-xl shrink-0 animate-pulse">
                  <FileText size={18} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-black text-slate-800 truncate" title={activeFile.name}>
                    {activeFile.name}
                  </h3>
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-0.5">
                    {formatBytes(activeFile.size)} • {activeFile.type || 'Ficheiro'}
                  </p>
                </div>
              </div>
              
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => handleDownloadFile(activeFile)}
                  title="Descarregar Ficheiro para o disco"
                  className="p-2 bg-slate-50 hover:bg-indigo-600 text-slate-600 hover:text-white rounded-xl border border-slate-200 hover:border-indigo-600 shadow-3xs transition cursor-pointer"
                >
                  <Download size={14} />
                </button>
                <button
                  onClick={() => setSelectedFile(null)}
                  className="p-2 bg-slate-50 hover:bg-slate-100 text-slate-500 hover:text-slate-800 rounded-xl border border-slate-200 shadow-3xs transition cursor-pointer"
                  title="Fechar Visualizador"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {/* Viewer Stage */}
            <div className="flex-1 overflow-y-auto py-4 flex flex-col justify-between gap-4">
              <div className="flex-1 w-full flex flex-col items-stretch">
                {activeFile.dataUrl ? (
                  activeFile.type?.includes('pdf') || activeFile.name.toLowerCase().endsWith('.pdf') ? (
                    <div className="w-full flex-1 min-h-[350px] lg:min-h-[450px] flex flex-col items-center justify-center bg-slate-50 border border-slate-150 rounded-2xl p-6 lg:p-8 text-center space-y-6">
                      <div className="w-20 h-20 bg-indigo-50 text-indigo-700 border-2 border-indigo-100 rounded-3xl flex items-center justify-center shadow-3xs relative">
                        <FileText size={36} />
                        <div className="absolute -bottom-1 -right-1 px-2 py-0.5 bg-indigo-700 text-white rounded-lg text-[9px] font-black tracking-wider uppercase shadow-xs">
                          PDF
                        </div>
                      </div>

                      <div className="space-y-1.5 max-w-sm">
                        <h4 className="text-sm font-black text-slate-800 break-all leading-snug">
                          {activeFile.name}
                        </h4>
                        <p className="text-[10px] text-slate-400 font-extrabold uppercase tracking-widest">
                          Tamanho: {formatBytes(activeFile.size)}
                        </p>
                      </div>

                      <div className="p-4 bg-amber-50/60 border border-amber-200 rounded-xl max-w-md text-left">
                        <p className="text-[11px] text-amber-800 font-semibold leading-relaxed">
                          ⚠️ <strong>Proteção do Navegador:</strong> Devido às políticas de segurança e sandbox do visualizador do seu navegador, a incorporação direta de PDFs de forma integrada pode ficar suspensa. Para máximo suporte e resolução de leitura, utilize as opções abaixo.
                        </p>
                      </div>

                      <div className="w-full max-w-xs flex flex-col gap-2.5">
                        <a 
                          href={pdfBlobUrl || activeFile.dataUrl} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="w-full py-3.5 px-4 bg-indigo-700 hover:bg-indigo-800 text-white font-extrabold text-xs uppercase tracking-wider rounded-xl transition flex items-center justify-center gap-2 shadow-md hover:shadow-indigo-100 cursor-pointer text-center"
                        >
                          <ExternalLink size={14} />
                          <span>Visualizar em Novo Separador</span>
                        </a>

                        <button 
                          onClick={() => handleDownloadFile(activeFile)}
                          className="w-full py-3 px-4 bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 font-bold text-xs uppercase tracking-wider rounded-xl transition flex items-center justify-center gap-2 shadow-3xs cursor-pointer"
                        >
                          <Download size={14} />
                          <span>Descarregar para Computador</span>
                        </button>
                      </div>
                    </div>
                  ) : activeFile.type?.includes('image') || /\.(png|jpe?g|gif|svg|webp)$/i.test(activeFile.name) ? (
                    <div className="w-full flex-1 min-h-[350px] flex items-center justify-center bg-slate-50 border border-slate-200 rounded-2xl p-6 shadow-inner">
                      <img 
                        src={activeFile.dataUrl} 
                        alt={activeFile.name} 
                        className="max-w-full max-h-[450px] object-contain rounded-lg shadow-sm" 
                      />
                    </div>
                  ) : (
                    <div className="w-full flex-1 min-h-[350px] flex flex-col items-center justify-center bg-slate-50/50 border border-slate-200 rounded-2xl p-8 text-center">
                      <div className="w-16 h-16 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center mb-4 border border-indigo-100">
                        <FileText size={32} />
                      </div>
                      <h4 className="text-sm font-black text-slate-700">Pré-visualização indisponível</h4>
                      <p className="text-xs text-slate-400 mt-2 max-w-sm">
                        O visualizador integrado suporta ficheiros PDF e formatos de imagem (PNG, JPG, etc.). Para formatos como DOCX, XLSX ou ZIP, use a barra acima para descarregá-lo e visualizá-lo offline.
                      </p>
                    </div>
                  )
                ) : (
                  <div className="w-full flex-1 min-h-[350px] flex flex-col items-center justify-center bg-slate-50/50 border border-slate-200 rounded-2xl p-8 text-center">
                    <div className="w-16 h-16 bg-red-50 text-red-650 rounded-2xl flex items-center justify-center mb-4 border border-red-100">
                      <AlertCircle size={32} />
                    </div>
                    <h4 className="text-sm font-black text-rose-800">Erro de Referência de Dados</h4>
                    <p className="text-xs text-rose-500 mt-2 max-w-sm">
                      Não foi possível encontrar a origem do ficheiro base64. O ficheiro pode ter sido removido ou está vazio.
                    </p>
                  </div>
                )}
              </div>

              {/* Edit notes drawer inline */}
              {activeFile.key && (
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-150 shrink-0 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-[10px] font-black uppercase text-slate-400 tracking-wider">
                      Observações / Anotações do Documento
                    </label>
                    <button
                      onClick={() => handleUpdateFileNotes(activeFile.key!, activeFile.id!, docNotes)}
                      className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-black transition cursor-pointer shadow-xs active:scale-95"
                    >
                      <Save size={10} />
                      <span>Guardar Anotações</span>
                    </button>
                  </div>
                  <textarea
                    placeholder="Adicione notas, datas de expiração ou observações adicionais a esta prova documental..."
                    value={docNotes}
                    onChange={(e) => setDocNotes(e.target.value)}
                    className="w-full text-xs p-3 border border-slate-200 rounded-xl bg-white text-slate-800 placeholder-slate-400 focus:outline-hidden focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400 min-h-[70px] resize-none transition shadow-3xs"
                  />
                  <p className="text-[9px] text-slate-400 font-medium italic">
                    Escreva as suas anotações acima e clique em <strong className="text-indigo-600 font-black">"Guardar Anotações"</strong> para as gravar no processo.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Shared Notes Management Modal */}
        {notesModalData && (
          <NotesModal
            isOpen={!!notesModalData}
            onClose={() => {
              setNotesModalData(null);
            }}
            processo={processo}
            defaultNodeKey={notesModalData.nodeKey}
            defaultNodeTitle={notesModalData.nodeTitle}
            onSaveProcess={async (updated) => {
              if (onUpdateProcess) {
                onUpdateProcess(updated);
              }
            }}
            allActors={allActors}
            currentUserEmail="amitomj@gmail.com"
          />
        )}

      </div>
    </div>
  );
}
