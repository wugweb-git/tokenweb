'use client'

import { Columns3 } from 'lucide-react'

import { BaseIconToken, type BaseIconTokenProps } from './icon-token'

type GutterTokenProps = Omit<BaseIconTokenProps, 'icon'> & {
  icon?: BaseIconTokenProps['icon']
}

function GutterToken({ icon: Icon = Columns3, ...props }: GutterTokenProps) {
  return <BaseIconToken icon={Icon} {...props} />
}

export { GutterToken, type GutterTokenProps }
