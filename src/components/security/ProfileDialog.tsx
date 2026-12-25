import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useToast } from '@/hooks/use-toast';
import { Loader2, User } from 'lucide-react';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * The signed-in user's own details. An admin may change their own name here; everyone else (and a firm or
 * platform login, which has no society user row) only reads it. Email, password and role stay in User Management.
 */
export const ProfileDialog: React.FC<Props> = ({ open, onOpenChange }) => {
  const { language, t } = useLanguage();
  const hi = language === 'hi';
  const { user, updateMyName } = useAuth();
  const { society } = useData();
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const savedName = user?.name ?? '';

  useEffect(() => { if (open) setName(savedName); }, [open, savedName]);

  if (!user) return null;
  const isPlatform = user.societyId === 'PLATFORM';
  const canEdit = user.role === 'admin' && !user.firm && !isPlatform;
  const clean = name.trim();

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clean || clean === savedName || busy) return;
    setBusy(true);
    const saved = await updateMyName(clean);
    setBusy(false);
    if (!saved) {
      toast({
        title: hi ? 'नाम सेव नहीं हुआ' : 'Name was not saved',
        description: hi ? 'पुराना नाम ही रहेगा। इंटरनेट देखकर दोबारा कोशिश करें।' : 'The old name is unchanged. Check the connection and try again.',
        variant: 'destructive',
        duration: 10000,
      });
      return;
    }
    toast({ title: hi ? 'नाम बदल गया' : 'Name changed', description: clean });
    onOpenChange(false);
  };

  const rows: [string, string][] = [
    [hi ? 'ईमेल' : 'Email', user.email],
    [hi ? 'भूमिका' : 'Role', t(user.role)],
    ...(user.firm ? [[hi ? 'फ़र्म' : 'Firm', user.firm.name] as [string, string]] : []),
    ...(isPlatform ? [] : [[hi ? 'समिति' : 'Society', hi ? (society.nameHi || society.name) : society.name] as [string, string]]),
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <User className="h-5 w-5" />
            {hi ? 'प्रोफ़ाइल' : 'Profile'}
          </DialogTitle>
          <DialogDescription>
            {hi ? 'आप इस लॉगिन से काम कर रहे हैं।' : 'You are signed in with this login.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={save} className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="profile-name">{hi ? 'नाम' : 'Name'}</Label>
            {canEdit
              ? <Input id="profile-name" value={name} maxLength={100} disabled={busy} onChange={(e) => setName(e.target.value)} />
              : <p id="profile-name" className="font-medium break-words">{savedName}</p>}
            {canEdit && !clean && <p className="text-xs text-destructive">{hi ? 'नाम आवश्यक है' : 'Name required'}</p>}
          </div>
          <dl className="space-y-2 rounded-lg border p-3 text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="flex gap-3">
                <dt className="w-16 shrink-0 text-muted-foreground">{label}</dt>
                <dd className="min-w-0 break-words font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          {canEdit ? (
            <>
              <p className="text-xs text-muted-foreground">
                {hi ? 'ईमेल, पासवर्ड या भूमिका उपयोगकर्ता प्रबंधन में बदलें।' : 'Change the email, password or role in User Management.'}
              </p>
              <Button type="submit" className="w-full" disabled={busy || !clean || clean === savedName}>
                {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                {hi ? 'नाम सेव करें' : 'Save name'}
              </Button>
            </>
          ) : !user.firm && !isPlatform && (
            <p className="text-xs text-muted-foreground">
              {hi ? 'नाम बदलवाने के लिए अपनी समिति के Admin से कहें।' : 'Ask your society\'s Admin to change your name.'}
            </p>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
};
