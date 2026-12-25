import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { OnPageRoutingModule } from './on-routing.module';

import { OnPage } from './on.page';
import { FooterComponent } from 'src/app/shared/footer.component';
import { TopicCardComponent } from 'src/app/shared/topic-card.component';
import { PagePlaceholderComponent } from '../../shared/page-placeholder.component';
import { SubjectIconComponent } from 'src/app/shared/subject-icon.component';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    OnPageRoutingModule,
    FooterComponent,
    TopicCardComponent,
    PagePlaceholderComponent,
    SubjectIconComponent,
  ],
  declarations: [OnPage],
})
export class OnPageModule {}
