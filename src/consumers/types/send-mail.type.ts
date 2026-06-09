export type SendMailJobDataType = {
  to: string;
  subject: string;
  language: 'vi' | 'en';
  template: string;
  context: Record<string, any>;
};
