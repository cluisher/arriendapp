-- Soporte para contratos de servicios de software, pago único, factura y correo certificado
ALTER TABLE contracts ADD COLUMN contractCategory TEXT;
ALTER TABLE contracts ADD COLUMN billingMode TEXT;
ALTER TABLE contracts ADD COLUMN serviceDescription TEXT;
ALTER TABLE contracts ADD COLUMN invoiceNumber TEXT;
ALTER TABLE contracts ADD COLUMN certmailMessageId TEXT;
ALTER TABLE contracts ADD COLUMN certmailSentAt TEXT;
ALTER TABLE contracts ADD COLUMN certmailStatus TEXT;
