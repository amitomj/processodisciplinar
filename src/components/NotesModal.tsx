import React, { useState, useEffect } from 'react';
import { 
  X, 
  Plus, 
  Trash2, 
  Edit2, 
  MessageSquare, 
  Clock, 
  Lock, 
  Users, 
  Globe, 
  Bell, 
  BellOff, 
  User,
  ShieldAlert,
  Save
} from 'lucide-react';
import { Processo, ProcessoNota } from '../db';

interface NotesModalProps {
  isOpen: boolean;
  onClose: () => void;
  processo: Processo;
  defaultNodeKey?: string;
  defaultNodeTitle?: string;
  onSaveProcess: (updated: Processo) => Promise<void>;
  allActors: { id?: number; nome: string; type: 'instrutor' | 'juiz' }[];
  currentUserEmail: string;
}

export default function NotesModal({
  isOpen,
  onClose,
  processo,
  defaultNodeKey,
  defaultNodeTitle,
  onSaveProcess,
  allActors,
  currentUserEmail
}: NotesModalProps) {
  const [noteText, setNoteText] = useState('');
  const [noteAuthor, setNoteAuthor] = useState(currentUserEmail || 'amitomj@gmail.com');
  const [visibility, setVisibility] = useState<'todos' | 'alguns' | 'apenas_eu'>('todos');
  const [selectedActors, setSelectedActors] = useState<string[]>([]);
  const [hasReminder, setHasReminder] = useState(false);
  const [reminderAt, setReminderAt] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [viewTab, setViewTab] = useState<'step' | 'all'>(defaultNodeKey ? 'step' : 'all');

  // Sync tab when modal opens with a node key
  useEffect(() => {
    if (defaultNodeKey) {
      setViewTab('step');
    } else {
      setViewTab('all');
    }
  }, [defaultNodeKey]);

  if (!isOpen) return null;

  // Filter notes based on the current view tab
  const allNotes = processo.notes || [];
  const filteredNotes = viewTab === 'step' && defaultNodeKey
    ? allNotes.filter(n => n.nodeKey === defaultNodeKey)
    : allNotes;

  const handleActorToggle = (actorNome: string) => {
    setSelectedActors(prev => 
      prev.includes(actorNome) 
        ? prev.filter(name => name !== actorNome) 
        : [...prev, actorNome]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;

    const newNote: ProcessoNota = {
      id: editingNoteId || Math.random().toString(36).substr(2, 9),
      nodeKey: defaultNodeKey || undefined,
      text: noteText.trim(),
      createdAt: editingNoteId 
        ? (allNotes.find(n => n.id === editingNoteId)?.createdAt || Date.now()) 
        : Date.now(),
      author: noteAuthor.trim() || currentUserEmail || 'amitomj@gmail.com',
      visibility,
      visibleToActors: visibility === 'alguns' ? selectedActors : undefined,
      reminderAt: hasReminder && reminderAt ? reminderAt : undefined,
      alarmDismissed: editingNoteId 
        ? (allNotes.find(n => n.id === editingNoteId)?.alarmDismissed || false) 
        : false
    };

    let updatedNotes = [...allNotes];
    if (editingNoteId) {
      updatedNotes = updatedNotes.map(n => n.id === editingNoteId ? newNote : n);
    } else {
      updatedNotes.push(newNote);
    }

    try {
      await onSaveProcess({ ...processo, notes: updatedNotes });
      // Reset form
      setNoteText('');
      setEditingNoteId(null);
      setHasReminder(false);
      setReminderAt('');
      setVisibility('todos');
      setSelectedActors([]);
    } catch (err) {
      console.error('Error saving note:', err);
    }
  };

  const handleEditInit = (note: ProcessoNota) => {
    setEditingNoteId(note.id);
    setNoteText(note.text);
    setNoteAuthor(note.author);
    setVisibility(note.visibility);
    setSelectedActors(note.visibleToActors || []);
    setHasReminder(!!note.reminderAt);
    setReminderAt(note.reminderAt || '');
  };

  const handleCancelEdit = () => {
    setEditingNoteId(null);
    setNoteText('');
    setHasReminder(false);
    setReminderAt('');
    setVisibility('todos');
    setSelectedActors([]);
  };

  const handleDelete = async (noteId: string) => {
    if (confirm('Tem a certeza de que deseja eliminar esta nota?')) {
      const updatedNotes = allNotes.filter(n => n.id !== noteId);
      try {
        await onSaveProcess({ ...processo, notes: updatedNotes });
        if (editingNoteId === noteId) {
          handleCancelEdit();
        }
      } catch (err) {
        console.error('Error deleting note:', err);
      }
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fade-in">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl flex flex-col max-h-[90vh] border border-slate-100 overflow-hidden">
        
        {/* Header */}
        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-50 rounded-lg text-indigo-600">
              <MessageSquare size={18} />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider">
                Notas & Lembretes do Processo
              </h3>
              <p className="text-[11px] text-slate-400 font-bold mt-0.5">
                Processo: <span className="font-mono text-indigo-700 font-black">{processo.numeroProcesso || `ID #${processo.id}`}</span> • Arguido: <span className="text-slate-600">{processo.nomeArguido}</span>
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 hover:bg-slate-200/80 rounded-lg text-slate-400 hover:text-slate-600 transition cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Modal Tabs if opened inside a specific step */}
        {defaultNodeKey && (
          <div className="flex border-b border-slate-100 bg-slate-50/30 text-xs font-bold">
            <button
              onClick={() => setViewTab('step')}
              className={`flex-1 py-3 text-center border-b-2 transition ${
                viewTab === 'step' 
                  ? 'border-indigo-600 text-indigo-700 bg-white font-extrabold' 
                  : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50/50'
              }`}
            >
              Passo Atual ({defaultNodeTitle || 'Este trâmite'})
            </button>
            <button
              onClick={() => setViewTab('all')}
              className={`flex-1 py-3 text-center border-b-2 transition ${
                viewTab === 'all' 
                  ? 'border-indigo-600 text-indigo-700 bg-white font-extrabold' 
                  : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50/50'
              }`}
            >
              Todas as Notas do Processo ({allNotes.length})
            </button>
          </div>
        )}

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          
          {/* Note Form Section */}
          <div className="bg-slate-50/60 border border-slate-200/80 rounded-xl p-4 space-y-4">
            <h4 className="text-xs font-black text-slate-500 uppercase tracking-wider">
              {editingNoteId ? '✏️ Editar Nota' : '➕ Criar Nova Nota'}
              {defaultNodeKey && viewTab === 'step' && (
                <span className="text-indigo-600 lowercase font-medium ml-1">
                  (associada a: {defaultNodeTitle})
                </span>
              )}
            </h4>
            
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Text Area */}
              <div>
                <textarea
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Escreva a sua nota ou lembrete importante aqui..."
                  className="w-full h-24 p-3 border border-slate-200 rounded-xl text-xs bg-white text-slate-800 focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 focus:outline-hidden transition resize-none shadow-3xs"
                  required
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Author Selection */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest">
                    Criado Por / Autor
                  </label>
                  <div className="relative">
                    <User size={13} className="absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      value={noteAuthor}
                      onChange={(e) => setNoteAuthor(e.target.value)}
                      placeholder="Identifique-se ou email"
                      className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-lg text-xs bg-white text-slate-800 focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 focus:outline-hidden transition"
                    />
                  </div>
                </div>

                {/* Alarm/Reminder Integration */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest">
                      Alarme / Lembrete
                    </label>
                    <button
                      type="button"
                      onClick={() => setHasReminder(!hasReminder)}
                      className={`text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded transition ${
                        hasReminder 
                          ? 'bg-amber-500 text-white' 
                          : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                      }`}
                    >
                      {hasReminder ? 'Ativado' : 'Desativado'}
                    </button>
                  </div>
                  <div className="relative">
                    <Bell size={13} className={`absolute left-3 top-2.5 ${hasReminder ? 'text-amber-500' : 'text-slate-400'}`} />
                    <input
                      type="datetime-local"
                      value={reminderAt}
                      disabled={!hasReminder}
                      onChange={(e) => setReminderAt(e.target.value)}
                      className={`w-full pl-8 pr-3 py-2 border rounded-lg text-xs transition ${
                        hasReminder 
                          ? 'bg-white border-slate-200 text-slate-800 focus:ring-1 focus:ring-indigo-500' 
                          : 'bg-slate-100 border-slate-150 text-slate-400 cursor-not-allowed'
                      }`}
                      required={hasReminder}
                    />
                  </div>
                </div>
              </div>

              {/* Visibility Options */}
              <div className="border-t border-slate-200/60 pt-3.5 space-y-2.5">
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest">
                  Quem pode visualizar esta nota?
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => { setVisibility('todos'); setSelectedActors([]); }}
                    className={`p-2.5 border rounded-xl flex items-center gap-2 text-xs font-bold transition cursor-pointer ${
                      visibility === 'todos'
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800 shadow-3xs'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Globe size={13} className="text-emerald-500" />
                    <div className="text-left">
                      <p className="leading-tight">Todos</p>
                      <p className="text-[9px] text-slate-400 font-semibold leading-tight">Visível para todos</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setVisibility('apenas_eu'); setSelectedActors([]); }}
                    className={`p-2.5 border rounded-xl flex items-center gap-2 text-xs font-bold transition cursor-pointer ${
                      visibility === 'apenas_eu'
                        ? 'bg-blue-50 border-blue-300 text-blue-800 shadow-3xs'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Lock size={13} className="text-blue-500" />
                    <div className="text-left">
                      <p className="leading-tight">Apenas Eu</p>
                      <p className="text-[9px] text-slate-400 font-semibold leading-tight">Totalmente privado</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setVisibility('alguns')}
                    className={`p-2.5 border rounded-xl flex items-center gap-2 text-xs font-bold transition cursor-pointer ${
                      visibility === 'alguns'
                        ? 'bg-purple-50 border-purple-300 text-purple-800 shadow-3xs'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Users size={13} className="text-purple-500" />
                    <div className="text-left">
                      <p className="leading-tight">Alguns...</p>
                      <p className="text-[9px] text-slate-400 font-semibold leading-tight">Escolher destinatários</p>
                    </div>
                  </button>
                </div>

                {/* Shared Selectors for 'alguns' */}
                {visibility === 'alguns' && (
                  <div className="bg-purple-50/20 border border-purple-100 p-3.5 rounded-xl space-y-2 mt-2">
                    <p className="text-[10px] font-black uppercase text-purple-700 tracking-wider">
                      Selecione os Atores com acesso:
                    </p>
                    {allActors.length === 0 ? (
                      <p className="text-[10px] text-slate-400 italic">Nenhum instrutor ou juiz registado para selecionar.</p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-32 overflow-y-auto pr-1">
                        {allActors.map((actor, idx) => {
                          const isChecked = selectedActors.includes(actor.nome);
                          return (
                            <label 
                              key={`${actor.type}-${actor.nome}-${actor.id || idx}-${idx}`} 
                              className="flex items-center gap-2 bg-white p-2 rounded-lg border border-slate-150 text-[11px] font-bold cursor-pointer hover:bg-slate-50 select-none transition"
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => handleActorToggle(actor.nome)}
                                className="h-3.5 w-3.5 text-purple-600 focus:ring-purple-500 rounded border-slate-300"
                              />
                              <span className="truncate flex-1">{actor.nome}</span>
                              <span className="text-[8px] uppercase font-black px-1.5 py-0.25 bg-slate-100 rounded text-slate-500">
                                {actor.type === 'instrutor' ? 'Instr.' : 'Juiz'}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Form Buttons */}
              <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-150">
                {editingNoteId && (
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-750 font-bold rounded-lg text-xs cursor-pointer transition"
                  >
                    Cancelar
                  </button>
                )}
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold rounded-lg text-xs cursor-pointer shadow-xs transition flex items-center gap-1.5"
                >
                  <Save size={12} />
                  <span>{editingNoteId ? 'Guardar Alterações' : 'Guardar Nota'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Notes List Section */}
          <div className="space-y-3">
            <h4 className="text-xs font-black text-slate-500 uppercase tracking-wider flex items-center justify-between">
              <span>Notas Existentes ({filteredNotes.length})</span>
              {viewTab === 'step' && (
                <span className="text-[10px] lowercase text-slate-400 font-semibold">
                  (filtradas por este passo)
                </span>
              )}
            </h4>

            {filteredNotes.length === 0 ? (
              <div className="p-8 text-center text-slate-400 bg-slate-50/40 rounded-xl border border-dashed border-slate-200">
                <MessageSquare size={24} className="mx-auto text-slate-350 mb-1.5" />
                <p className="text-xs font-bold">Nenhuma nota ou lembrete encontrado.</p>
                <p className="text-[10px] text-slate-400 mt-0.5">Use o formulário acima para registar uma nota relevante.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {filteredNotes.map((note) => {
                  // Beautiful pastel background depending on visibility
                  const bgClass = note.visibility === 'apenas_eu'
                    ? 'bg-blue-50/40 border-blue-150 hover:bg-blue-50/60'
                    : note.visibility === 'alguns'
                    ? 'bg-purple-55/30 border-purple-150 hover:bg-purple-55/40'
                    : 'bg-amber-50/30 border-amber-150 hover:bg-amber-50/50';

                  const badgeClass = note.visibility === 'apenas_eu'
                    ? 'bg-blue-100 text-blue-700'
                    : note.visibility === 'alguns'
                    ? 'bg-purple-100 text-purple-700'
                    : 'bg-emerald-100 text-emerald-700';

                  const badgeLabel = note.visibility === 'apenas_eu'
                    ? 'Privado'
                    : note.visibility === 'alguns'
                    ? `Partilhado (${note.visibleToActors?.length || 0})`
                    : 'Público (Todos)';

                  return (
                    <div 
                      key={note.id}
                      className={`p-4 border rounded-xl transition duration-150 relative space-y-2.5 ${bgClass}`}
                    >
                      {/* Top row */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-white border border-slate-150 flex items-center justify-center font-bold text-slate-600 text-[10px]">
                            {note.author.substring(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <p className="text-[11px] font-extrabold text-slate-705 leading-tight">{note.author}</p>
                            <p className="text-[9px] text-slate-400 font-semibold">{new Date(note.createdAt).toLocaleString('pt-PT')}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          <span className={`text-[8px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-md ${badgeClass}`}>
                            {badgeLabel}
                          </span>
                          <button
                            onClick={() => handleEditInit(note)}
                            className="p-1 hover:bg-white rounded-md text-slate-400 hover:text-indigo-600 transition cursor-pointer"
                            title="Editar Nota"
                          >
                            <Edit2 size={11} />
                          </button>
                          <button
                            onClick={() => handleDelete(note.id)}
                            className="p-1 hover:bg-white rounded-md text-slate-400 hover:text-red-550 transition cursor-pointer"
                            title="Eliminar Nota"
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>

                      {/* Content */}
                      <p className="text-xs text-slate-700 font-medium leading-relaxed whitespace-pre-wrap">
                        {note.text}
                      </p>

                      {/* Footer Info (Reminders, steps context) */}
                      {(note.reminderAt || note.nodeKey) && (
                        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100/60 text-[9px] font-bold">
                          {note.reminderAt && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800">
                              <Bell size={9} className="animate-bounce" />
                              Alarme: {new Date(note.reminderAt).toLocaleString('pt-PT')}
                            </span>
                          )}
                          {note.nodeKey && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200">
                              🔗 Passo Associado
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400 font-bold uppercase tracking-wider">
          <span>Visualização Segura baseada em Permissões</span>
          <div className="flex items-center gap-1 text-slate-500">
            <User size={10} />
            <span>Perfil Ativo: {currentUserEmail}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
