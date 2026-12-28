import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { OnPageRoutingModule } from './on-routing.module';

import { OnPage } from './on.page';
import { FooterComponent } from 'src/app/shared/footer.component';
import { ModelFilterComponent } from 'src/app/shared/model-filter.component';
import { PagePlaceholderComponent } from '../../shared/page-placeholder.component';
import { SubjectIconComponent } from 'src/app/shared/subject-icon.component';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    OnPageRoutingModule,
    FooterComponent,
    ModelFilterComponent,
    PagePlaceholderComponent,
    SubjectIconComponent,
  ],
  declarations: [OnPage],
})
export class OnPageModule {}
