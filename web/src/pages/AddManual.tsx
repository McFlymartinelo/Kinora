import { useNavigate, useSearchParams } from 'react-router';
import { api } from '../api';
import { CopyForm } from '../components/CopyForm';
import { PageTitle } from '../components/ui';
import { addedNotice } from '../labels';

export function AddManual() {
  const title = useSearchParams()[0].get('titre') ?? '';
  const navigate = useNavigate();
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <PageTitle back={`/ajouter${title ? `?${new URLSearchParams({ q: title })}` : ''}`}>Saisie manuelle</PageTitle>
      <CopyForm manualTitle={title} submitLabel="Ajouter à ma collection" save={api.addCopy}
        onSaved={(copy) => navigate('/', { state: { notice: addedNotice(copy) } })} />
    </div>
  );
}
