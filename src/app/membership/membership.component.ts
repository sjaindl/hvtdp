import { Component, OnInit, inject, ChangeDetectionStrategy, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ClubService } from '../services/club.service';
import { DocumentService } from '../services/document.service';
import { Member } from '../shared/member';
import { CLUB_EMAIL } from '../shared/seasons';
import { DateUtil } from '../shared/utils/date.util';
import { TextUtil } from '../shared/utils/text.util';
import { PageIntroComponent } from '../ui/page-intro/page-intro.component';

interface MemberGroup {
  title: string;
  /**
   * In Strapi's order (by last name), shown last name first. `initial` is set on the first member
   * of each last-name initial (shown pink), `rest` is the remaining last name.
   */
  members: { firstName: string; initial: string; rest: string }[];
  /** "Stand 11.09.2026" (from the team page in Strapi), or ''. */
  asOf: string;
}

@Component({
  selector: 'app-membership',
  templateUrl: './membership.component.html',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageIntroComponent],
})
export class MembershipComponent implements OnInit {
  private clubService = inject(ClubService);
  private documentService = inject(DocumentService);
  private titleService = inject(Title);
  private metaTagService = inject(Meta);

  /** The membership form is the Strapi document with the slug 'beitrittserklaerung'. */
  readonly formUrl = signal<string | null>(null);
  readonly mailUrl = `mailto:${CLUB_EMAIL}?subject=${encodeURIComponent('Mitgliedschaft HV TDP Stainz')}`;
  readonly email = CLUB_EMAIL;

  readonly steps = [
    {
      title: 'Beitrittserklärung herunterladen',
      text: 'Das PDF-Formular findest du hier auf der Seite.',
    },
    {
      title: 'Ausfüllen & unterschreiben',
      text: 'Ausgefüllt kannst du sie einscannen oder fotografieren.',
    },
    { title: 'Per E-Mail senden', text: `An ${CLUB_EMAIL} – wir melden uns bei dir.` },
  ];

  readonly types = [
    {
      icon: 'sports_soccer',
      title: 'Aktives Mitglied',
      text: 'Du kickst mit – bei Training, Meisterschaft und Turnieren.',
    },
    {
      icon: 'favorite',
      title: 'Förderndes Mitglied',
      text: 'Du unterstützt den Verein, ohne selbst am Ball zu sein.',
    },
    {
      icon: 'child_care',
      title: 'Kids Corner',
      text: 'Für unseren jüngsten Nachwuchs und die Fans von morgen.',
    },
  ];

  readonly groups = signal<MemberGroup[]>([
    { title: 'Aktive Mitglieder', members: [], asOf: '' },
    { title: 'Fördernde Mitglieder', members: [], asOf: '' },
    { title: 'Kids Corner', members: [], asOf: '' },
  ]);

  ngOnInit() {
    this.titleService.setTitle('HV TDP Stainz: Mitgliedschaft');
    this.metaTagService.updateTag({
      name: 'description',
      content: 'Werde aktives oder förderndes Mitglied vom HV TDP Stainz.',
    });

    this.documentService
      .getDocument('beitrittserklaerung')
      .subscribe((document) => this.formUrl.set(document?.url ?? null));
    // Each list has its own "as of" date, maintained on the team page in Strapi.
    this.clubService.getTeamPage().subscribe((page) => {
      [page?.activeMembersAsOf, page?.supportingMembersAsOf, page?.kidsMembersAsOf].forEach(
        (date, index) =>
          this.patchGroup(index, { asOf: date ? `Stand ${DateUtil.formatDate(date)}` : '' })
      );
    });
    this.clubService.getMembers('Aktiv').subscribe((members) => this.setGroup(0, members));
    this.clubService.getMembers('Fördernd').subscribe((members) => this.setGroup(1, members));
    this.clubService.getMembers('Kids').subscribe((members) => this.setGroup(2, members));
  }

  private setGroup(index: number, members: Member[]) {
    // Strapi sorts by last name. NFC keeps "Ö" one character even if it is stored decomposed.
    const clean = (name: string) => TextUtil.titleCase((name ?? '').normalize('NFC').trim());
    let previous = '';
    this.patchGroup(index, {
      members: (members ?? []).map((member) => {
        const lastName = clean(member.lastName);
        const [first = ''] = lastName;
        // "Ö" and "O" count as the same letter.
        const newLetter = first.localeCompare(previous, 'de-DE', { sensitivity: 'base' }) !== 0;
        previous = first;
        return {
          firstName: clean(member.firstName),
          initial: newLetter ? first : '',
          rest: newLetter ? lastName.slice(first.length) : lastName,
        };
      }),
    });
  }

  private patchGroup(index: number, patch: Partial<MemberGroup>) {
    this.groups.update((groups) =>
      groups.map((group, i) => (i === index ? { ...group, ...patch } : group))
    );
  }
}
