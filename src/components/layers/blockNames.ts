/** What an entry is called where entries are listed: the form's cards, the
 *  layers panel and the story board all say the same name. */
import type { Label, LabelText } from '@/i18n/labels'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyItem = Record<string, any>

export function itemTitle(sectionKey: string, it: AnyItem, L: (text: Label) => string): string {
  switch (sectionKey) {
    case 'work':
      return it.position || it.name || L('New experience')
    case 'education':
      return [it.studyType, it.area].filter(Boolean).join(' ') || it.institution || L('New education')
    case 'projects':
      return it.name || L('New project')
    case 'skills':
      return it.name || L('New skill group')
    case 'languages':
      return it.language || L('New language')
    case 'certificates':
      return it.name || L('New certificate')
    case 'awards':
      return it.title || L('New award')
    case 'publications':
      return it.name || L('New publication')
    case 'volunteer':
      return it.position || it.organization || L('New role')
    case 'interests':
      return it.name || L('New interest')
    case 'references':
      return it.name || L('New reference')
    default:
      return it.name || L('New entry')
  }
}

export function itemSubtitle(sectionKey: string, it: AnyItem): string {
  switch (sectionKey) {
    case 'work':
      return it.name
    case 'education':
      return it.institution
    case 'volunteer':
      return it.organization
    case 'certificates':
      return it.issuer
    case 'awards':
      return it.awarder
    default:
      return ''
  }
}

/** The name of a field, as the form labels it. */
const FIELD_LABELS: Record<string, LabelText> = {
  label: 'Headline',
  image: 'Photo',
  email: 'Email',
  phone: 'Phone',
  url: 'Website',
  urlLabel: 'Link shown as',
  urlIcon: 'Icon',
  location: 'Location',
  profiles: 'Profiles & links',
  summary: 'Summary',
  summaryNote: 'Extra line',
  logo: 'Logo',
  logoExtras: 'Logos',
  badge: 'Entry badge',
  rail: 'Rail label',
  position: 'Job title',
  startDate: 'Start',
  endDate: 'End',
  highlights: 'Bullets',
  institution: 'Institution',
  organization: 'Organization',
  area: 'Field of study',
  studyType: 'Degree',
  score: 'Score',
  courses: 'Relevant courses',
  status: 'Status',
  level: 'Level',
  description: 'Description',
  links: 'More links',
  keywords: 'Keywords',
  rating: 'Level',
  title: 'Title',
  date: 'Date',
  releaseDate: 'Date',
  awarder: 'Awarder',
  issuer: 'Issuer',
  publisher: 'Publisher',
  language: 'Language',
  fluency: 'Fluency',
  reference: 'Reference',
  subtitle: 'Subtitle',
}

export function fieldLabel(sectionKey: string, field: string): LabelText {
  if (field === 'name') return sectionKey === 'work' ? 'Company' : 'Name'
  return FIELD_LABELS[field] ?? 'Text'
}
