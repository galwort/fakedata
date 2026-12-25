import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { IonicModule } from '@ionic/angular';

import { TopicsPageRoutingModule } from './topics-routing.module';

import { TopicsPage } from './topics.page';
import { ArchiveComponent } from '../../shared/archive.component';
import { PagePlaceholderComponent } from '../../shared/page-placeholder.component';
import { SubjectIconComponent } from '../../shared/subject-icon.component';
import { FooterComponent } from 'src/app/shared/footer.component';

@NgModule({
  imports: [
    CommonModule,
    IonicModule,
    TopicsPageRoutingModule,
    ArchiveComponent,
    PagePlaceholderComponent,
    SubjectIconComponent,
    FooterComponent,
  ],
  declarations: [TopicsPage],
})
export class TopicsPageModule {}
