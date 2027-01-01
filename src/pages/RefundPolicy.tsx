/**
 * Refund & Cancellation policy — SahakarLekha. Public page, no auth. The binding text lives in
 * src/content/legal/refundSections.tsx (shared with the prerender).
 */
import React from 'react';
import PublicLayout from '@/components/PublicLayout';
import { useDocumentMeta } from '@/lib/useDocumentMeta';
import { PAGE_META_EN } from '@/content/pageMetaEn';
import { useLanguage } from '@/contexts/LanguageContext';
import { SELLER_LINE } from '@/lib/seller';
import { Card, CardContent } from '@/components/ui/card';
import { SECTIONS } from '@/content/legal/refundSections';
import { Undo2 } from 'lucide-react';


const RefundPolicy: React.FC = () => {
  const { language } = useLanguage();
  const L = (hi: string, en: string) => (language === 'hi' ? hi : en);
  useDocumentMeta({
    title: L('Refund व रद्द करने की नीति — SahakarLekha | Refund Policy', PAGE_META_EN.refundPolicy.title),
    description: L(
      'SahakarLekha सदस्यता का refund — भुगतान के 15 दिन के भीतर पूरा शुल्क वापस; रद्द करने और refund माँगने का तरीका.',
      PAGE_META_EN.refundPolicy.description,
    ),
    canonicalPath: '/refund-policy',
  });
  return (
    <PublicLayout>
      {/* Hero Header */}
      <section className="relative overflow-hidden bg-gradient-to-br from-primary/5 via-background to-primary/10 py-16 sm:py-24">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center justify-center h-16 w-16 rounded-2xl bg-primary/10 mb-6">
            <Undo2 className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-3xl md:text-4xl lg:text-5xl font-extrabold text-foreground leading-tight">
            {L('Refund व रद्द करने की नीति', 'Refund & Cancellation Policy')}
          </h1>
          <p className="mt-4 text-sm text-muted-foreground">
            {L('प्रभावी तिथि: 1 जनवरी 2027', 'Effective Date: 1 January 2027')}
          </p>
        </div>
      </section>

      {/* Terms Sections */}
      {SECTIONS.map((section, idx) => (
        <section
          key={section.num}
          className={idx % 2 === 0 ? 'py-16 bg-white' : 'py-16 bg-muted/30'}
        >
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-start gap-4">
                  <div className="flex-shrink-0 h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                    <section.icon className="h-5 w-5 text-primary" />
                  </div>
                  <div className="flex-1">
                    <h2 className="text-xl font-bold text-foreground">
                      {section.num}. {L(section.title.hi, section.title.en)}
                    </h2>
                    <div className="mt-4">
                      {language === 'hi' ? section.hi : section.en}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>
      ))}

      {/* Contact Section */}
      <section className="py-16 bg-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <Card>
            <CardContent className="pt-6">
              <h2 className="text-xl font-bold text-foreground mb-4">
                {L('संपर्क', 'Contact')}
              </h2>
              <p className="text-muted-foreground leading-relaxed">
                {L(
                  'इस नीति से संबंधित किसी भी प्रश्न के लिए, कृपया हमसे संपर्क करें:',
                  'For any queries regarding this policy, please contact us:',
                )}
              </p>
              <p className="mt-2 font-medium text-foreground">
                {L('ईमेल:', 'Email:')} <a href="mailto:support@sahakarlekha.com" className="text-primary hover:underline">support@sahakarlekha.com</a>
              </p>
              <p className="mt-4 text-sm text-muted-foreground">{L(SELLER_LINE.hi, SELLER_LINE.en)}</p>
              <p className="mt-4 text-sm text-muted-foreground">
                <strong>{L('प्रभावी तिथि:', 'Effective Date:')}</strong> {L('1 जनवरी 2027', '1 January 2027')}
              </p>
            </CardContent>
          </Card>
        </div>
      </section>
    </PublicLayout>
  );
};

export default RefundPolicy;
