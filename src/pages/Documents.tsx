import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { PAYS_LIST } from '@/types/auth';
import { isGlobalRole } from '@/lib/roles';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { FileText, Search, Upload, Download, Trash2, File, Image, FileSpreadsheet, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useViewSettings } from '@/hooks/useModuleAccess';

interface DocumentRow {
  id: string;
  name: string;
  file_path: string;
  file_size: number;
  mime_type: string | null;
  category: string;
  pays_id: string | null;
  uploaded_by_name: string | null;
  created_at: string;
}

const CATEGORIES = [
  { value: 'general', label: 'Général' },
  { value: 'facture', label: 'Facture' },
  { value: 'bon_livraison', label: 'Bon de livraison' },
  { value: 'contrat', label: 'Contrat' },
  { value: 'rapport', label: 'Rapport' },
  { value: 'autre', label: 'Autre' },
];

const formatFileSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
};

const getFileIcon = (mimeType: string | null) => {
  if (!mimeType) return File;
  if (mimeType.startsWith('image/')) return Image;
  if (mimeType.includes('spreadsheet') || mimeType.includes('excel') || mimeType.includes('csv')) return FileSpreadsheet;
  return FileText;
};

const Documents = () => {
  const { selectedPaysId, user } = useAuth();
  const { isColumnVisible: v } = useViewSettings('documents');
  const { toast } = useToast();
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadName, setUploadName] = useState('');
  const [uploadCategory, setUploadCategory] = useState('general');
  const [uploadPaysId, setUploadPaysId] = useState('');

  const fetchDocuments = async () => {
    setLoading(true);
    let query = supabase.from('documents').select('*').order('created_at', { ascending: false });
    if (selectedPaysId !== 'all') query = query.eq('pays_id', selectedPaysId);
    const { data, error } = await query;
    if (error) toast({ title: 'Erreur', description: error.message, variant: 'destructive' });
    else setDocuments((data as DocumentRow[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetchDocuments(); }, [selectedPaysId]);

  const filtered = documents.filter(d => {
    const matchSearch = d.name.toLowerCase().includes(search.toLowerCase());
    const matchCategory = categoryFilter === 'all' || d.category === categoryFilter;
    return matchSearch && matchCategory;
  });

  const handleUpload = async () => {
    if (!uploadFile || !uploadName) return;
    setUploading(true);

    const ext = uploadFile.name.split('.').pop();
    const filePath = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

    const { error: storageError } = await supabase.storage
      .from('documents')
      .upload(filePath, uploadFile);

    if (storageError) {
      toast({ title: 'Erreur upload', description: storageError.message, variant: 'destructive' });
      setUploading(false);
      return;
    }

    const { error: dbError } = await supabase.from('documents').insert({
      name: uploadName,
      file_path: filePath,
      file_size: uploadFile.size,
      mime_type: uploadFile.type || null,
      category: uploadCategory,
      pays_id: (uploadPaysId && uploadPaysId !== 'none') ? uploadPaysId : (selectedPaysId !== 'all' ? selectedPaysId : null),
      uploaded_by: user?.id,
      uploaded_by_name: user ? `${user.firstName} ${user.lastName}` : null,
    } as any);

    if (dbError) {
      toast({ title: 'Erreur', description: dbError.message, variant: 'destructive' });
    } else {
      toast({ title: 'Document ajouté', description: uploadName });
      setUploadOpen(false);
      setUploadFile(null);
      setUploadName('');
      setUploadCategory('general');
      setUploadPaysId('');
      fetchDocuments();
    }
    setUploading(false);
  };

  const handleDownload = async (doc: DocumentRow) => {
    const { data, error } = await supabase.storage.from('documents').createSignedUrl(doc.file_path, 60);
    if (error || !data) {
      toast({ title: 'Erreur', description: error?.message || 'Lien indisponible', variant: 'destructive' });
      return;
    }
    window.open(data.signedUrl, '_blank');
  };

  const handleDelete = async (doc: DocumentRow) => {
    const { error: storageErr } = await supabase.storage.from('documents').remove([doc.file_path]);
    if (storageErr) {
      toast({ title: 'Erreur', description: storageErr.message, variant: 'destructive' });
      return;
    }
    const { error: dbErr } = await supabase.from('documents').delete().eq('id', doc.id);
    if (dbErr) toast({ title: 'Erreur', description: dbErr.message, variant: 'destructive' });
    else {
      toast({ title: 'Document supprimé' });
      fetchDocuments();
    }
  };

  const isAdmin = isGlobalRole(user?.role);
  const canUpload = user && !['vendeur', 'client_grossiste', 'client_direct'].includes(user.role);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Documents</h1>
          <p className="text-muted-foreground">Gestion des fichiers et documents</p>
        </div>
        {canUpload && v('btn_upload') && (
          <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
            <DialogTrigger asChild>
              <Button className="gradient-primary"><Upload className="mr-2 h-4 w-4" /> Ajouter un document</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Ajouter un document</DialogTitle>
                <DialogDescription>Importez un fichier dans le système.</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="space-y-2">
                  <Label>Nom du document</Label>
                  <Input value={uploadName} onChange={e => setUploadName(e.target.value)} placeholder="Ex: Facture Mars 2026" />
                </div>
                <div className="space-y-2">
                  <Label>Catégorie</Label>
                  <Select value={uploadCategory} onValueChange={setUploadCategory}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Pays (optionnel)</Label>
                   <Select value={uploadPaysId} onValueChange={setUploadPaysId}>
                    <SelectTrigger><SelectValue placeholder="Tous les pays" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Tous les pays</SelectItem>
                      {PAYS_LIST.map(p => <SelectItem key={p.id} value={p.id}>{p.nom}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Fichier</Label>
                  <Input type="file" onChange={e => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setUploadFile(f);
                      if (!uploadName) setUploadName(f.name.replace(/\.[^/.]+$/, ''));
                    }
                  }} />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setUploadOpen(false)}>Annuler</Button>
                <Button className="gradient-primary" onClick={handleUpload} disabled={!uploadFile || !uploadName || uploading}>
                  {uploading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Envoi...</> : 'Ajouter'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-blue-500/10"><FileText className="h-5 w-5 text-blue-500" /></div>
          <div><p className="text-2xl font-bold">{documents.length}</p><p className="text-sm text-muted-foreground">Documents</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-emerald-500/10"><File className="h-5 w-5 text-emerald-500" /></div>
          <div><p className="text-2xl font-bold">{new Set(documents.map(d => d.category)).size}</p><p className="text-sm text-muted-foreground">Catégories</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-purple-500/10"><FileSpreadsheet className="h-5 w-5 text-purple-500" /></div>
          <div><p className="text-2xl font-bold">{formatFileSize(documents.reduce((s, d) => s + d.file_size, 0))}</p><p className="text-sm text-muted-foreground">Taille totale</p></div>
        </CardContent></Card>
      </div>

      {/* Table */}
      <Card>
        <div className="p-6">
          <div className="flex flex-col md:flex-row md:items-center gap-4 mb-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Rechercher un document..." className="pl-9" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-[180px]"><SelectValue placeholder="Catégorie" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes catégories</SelectItem>
                {CATEGORIES.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {loading ? (
            <div className="text-center py-8 text-muted-foreground">Chargement...</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  {v('doc_name') && <TableHead>Document</TableHead>}
                  {v('doc_category') && <TableHead>Catégorie</TableHead>}
                  {v('doc_pays') && <TableHead>Pays</TableHead>}
                  {v('doc_size') && <TableHead>Taille</TableHead>}
                  {v('doc_author') && <TableHead>Ajouté par</TableHead>}
                  {v('doc_date') && <TableHead>Date</TableHead>}
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map(doc => {
                  const Icon = getFileIcon(doc.mime_type);
                  const catLabel = CATEGORIES.find(c => c.value === doc.category)?.label || doc.category;
                  return (
                    <TableRow key={doc.id}>
                      {v('doc_name') && (
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Icon className="h-4 w-4 text-muted-foreground" />
                            <span className="font-medium">{doc.name}</span>
                          </div>
                        </TableCell>
                      )}
                      {v('doc_category') && <TableCell><Badge variant="outline">{catLabel}</Badge></TableCell>}
                      {v('doc_pays') && <TableCell className="text-sm">{doc.pays_id ? PAYS_LIST.find(p => p.id === doc.pays_id)?.nom || doc.pays_id : '—'}</TableCell>}
                      {v('doc_size') && <TableCell className="text-sm text-muted-foreground">{formatFileSize(doc.file_size)}</TableCell>}
                      {v('doc_author') && <TableCell className="text-sm">{doc.uploaded_by_name || '—'}</TableCell>}
                      {v('doc_date') && (
                        <TableCell className="text-sm text-muted-foreground">
                          {new Date(doc.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </TableCell>
                      )}
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          {v('btn_download') && (
                            <Button variant="ghost" size="icon" onClick={() => handleDownload(doc)} title="Télécharger">
                              <Download className="h-4 w-4" />
                            </Button>
                          )}
                          {isAdmin && v('btn_delete') && (
                            <Button variant="ghost" size="icon" onClick={() => handleDelete(doc)} title="Supprimer">
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          {!loading && filtered.length === 0 && (
            <div className="text-center py-8 text-muted-foreground">
              <FileText className="h-12 w-12 mx-auto mb-3 opacity-50" />
              <p>Aucun document trouvé.</p>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
};

export default Documents;
