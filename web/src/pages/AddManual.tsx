import { useSearchParams } from 'react-router';
import { api } from '../api';
import { CopyForm } from '../components/CopyForm';
import { Loading, PageTitle } from '../components/ui';
import { addUrl, copyFromCode, useAdded, useEan } from '../ean';

export function AddManual() {
  const [params] = useSearchParams();
  const title = params.get('titre') ?? '';
  const ean = params.get('ean');
  const code = useEan(ean);
  const added = useAdded();
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <PageTitle back={addUrl('/ajouter', { q: title, ean })}>Saisie manuelle</PageTitle>
      {code.isLoading ? <Loading /> : (
        <CopyForm manualTitle={title} submitLabel="Ajouter à ma collection" save={api.addCopy}
          copy={ean ? copyFromCode(ean, code.data) : undefined} onSaved={(copy) => added(copy, ean)} />
      )}
    </div>
  );
}
