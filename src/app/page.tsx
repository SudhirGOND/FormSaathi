'use client';

import { useState } from 'react';
import HomeScreen from '@/components/HomeScreen';
import FormFiller from '@/components/FormFiller';
import PaperScanner from '@/components/PaperScanner';
import UrlFormImporter from '@/components/UrlFormImporter';
import { FormTemplate, ScannedForm } from '@/types/form';

type AppScreen = 'home' | 'form-filler' | 'paper-scanner' | 'url-importer';

export default function HomePage() {
  const [screen, setScreen] = useState<AppScreen>('home');
  const [selectedTemplate, setSelectedTemplate] = useState<FormTemplate | null>(null);
  const [scannedForm, setScannedForm] = useState<ScannedForm | null>(null);

  const handleSelectTemplate = (template: FormTemplate) => {
    setSelectedTemplate(template);
    setScannedForm(null);
    setScreen('form-filler');
  };

  const handleScanForm = () => {
    setSelectedTemplate(null);
    setScreen('paper-scanner');
  };

  const handleOpenUrlForm = () => {
    setSelectedTemplate(null);
    setScreen('url-importer');
  };

  const handleScannedFormReady = (form: ScannedForm) => {
    setScannedForm(form);
    setScreen('form-filler');
  };

  const handleBack = () => {
    setScreen('home');
    setSelectedTemplate(null);
    setScannedForm(null);
  };

  return (
    <>
      {screen === 'home' && (
        <HomeScreen
          onSelectTemplate={handleSelectTemplate}
          onScanForm={handleScanForm}
          onOpenUrlForm={handleOpenUrlForm}
        />
      )}
      {screen === 'paper-scanner' && (
        <PaperScanner
          onFormReady={handleScannedFormReady}
          onBack={handleBack}
        />
      )}
      {screen === 'url-importer' && (
        <UrlFormImporter
          onFormReady={handleScannedFormReady}
          onSwitchToScanner={handleScanForm}
          onBack={handleBack}
        />
      )}
      {screen === 'form-filler' && (selectedTemplate || scannedForm) && (
        <FormFiller
          template={selectedTemplate}
          scannedForm={scannedForm}
          onBack={handleBack}
        />
      )}
    </>
  );
}
