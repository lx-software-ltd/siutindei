'use client';

import { useMemo, useState } from 'react';

import {
  measureSearchCardOrgName,
  searchCardNameWarning,
  searchMapOrgNameMaxWidth,
} from '../../lib/search-card-org-name';
import type { LanguageCode } from '../../lib/translations';
import { LanguageToggleInput } from '../ui/language-toggle-input';

interface OrganizationNameFieldProps {
  readonly readOnly: boolean;
  readonly values: Record<LanguageCode, string>;
  readonly onChange: (language: LanguageCode, value: string) => void;
  readonly hasError: boolean;
  readonly inputClassName: string;
}

/** Organisation name, with a warning when a translation is wider than the search card. */
export function OrganizationNameField({
  readOnly,
  values,
  onChange,
  hasError,
  inputClassName,
}: OrganizationNameFieldProps) {
  const [activeLanguage, setActiveLanguage] = useState<LanguageCode>('en');
  const warning = useMemo(
    () =>
      searchCardNameWarning(
        [
          { language: 'en', name: values.en },
          { language: 'zh', name: values.zh },
          { language: 'yue', name: values.yue },
        ],
        measureSearchCardOrgName,
        searchMapOrgNameMaxWidth(),
        activeLanguage
      ),
    [activeLanguage, values.en, values.yue, values.zh]
  );

  return (
    <>
      <LanguageToggleInput
        readOnly={readOnly}
        id='org-name'
        label='Name'
        required
        values={values}
        onChange={onChange}
        onActiveLanguageChange={setActiveLanguage}
        hasError={hasError}
        inputClassName={inputClassName}
      />
      {warning ? (
        <p role='status' className='mt-1 text-xs text-amber-800'>
          {warning}
        </p>
      ) : null}
    </>
  );
}
