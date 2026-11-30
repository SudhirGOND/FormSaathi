export interface FormField {
  id: string;
  labelHindi: string;
  labelEnglish: string;
  whereHint?: string; // Simple Hindi guide: where/what to write
  type: 'text' | 'number' | 'phone' | 'date' | 'account' | 'amount' | 'textarea' | 'select';
  placeholder?: string;
  value: string;
  status: 'empty' | 'active' | 'filled' | 'error';
  voicePrompt: string; // Hindi TTS prompt for this field
  options?: string[]; // For select fields
  format?: string;    // e.g., "digits-only", "INR", "DD/MM/YYYY"
}

export interface FormTemplate {
  id: string;
  nameHindi: string;
  nameEnglish: string;
  icon: string;
  color: string;
  bgColor: string;
  greeting: string;   // Initial Hindi greeting to speak
  fields: FormField[];
}

export interface ScannedForm {
  id: string;
  imageDataUrl: string;
  nameHindi: string;
  nameEnglish: string;
  explainHindi?: string; // Simple overview explaining the form & fields
  fields: FormField[];
  greeting: string;
}

export interface VoiceProcessResult {
  extractedValue: string;
  hindiConfirmation: string;
  error?: string;
}

export interface ScanFormResult {
  formTitle: string;
  formTitleHindi: string;
  fields: Omit<FormField, 'value' | 'status'>[];
  greeting: string;
}
